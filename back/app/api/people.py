from typing import Annotated

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import delete, select, text

from app.api.common import DB, Paging, commit, find, paginate
from app.core.security import MANAGERS, ROLE_LABELS, Actor, Admin, hash_password
from app.models.portal import AuthSession, Department, Role, User
from app.schemas.portal import (
    CreateUser,
    DepartmentCard,
    DepartmentInput,
    EntityId,
    Page,
    UpdateUser,
    UserCard,
)

router = APIRouter(tags=["Employees and departments"])


def user_card(user):
    return UserCard(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        position=user.position,
        role=user.role.name,
        role_name=ROLE_LABELS[user.role.name],
        is_active=user.is_active,
        department_id=user.department_id,
        department_name=user.department.name if user.department else None,
        manager_id=user.manager_id,
        manager_name=user.manager.full_name if user.manager else None,
        manager_can_approve=(
            user.manager is not None
            and user.manager.is_active
            and user.manager.role.name in MANAGERS
        ),
    )


def department_card(department):
    return DepartmentCard(
        id=department.id,
        name=department.name,
        head_id=department.head_id,
        head_name=department.head.full_name if department.head else None,
    )


def lock_hierarchy(db):
    db.execute(text("SELECT pg_advisory_xact_lock(41071201)"))


def get_role(db, name):
    return db.scalar(select(Role).where(Role.name == name))


@router.get("/users")
def users(
    db: DB,
    actor: Actor,
    paging: Paging,
    search: Annotated[str, Query(max_length=160)] = "",
    department_id: EntityId | None = None,
    position: Annotated[str, Query(max_length=120)] = "",
    include_inactive: bool = False,
) -> Page[UserCard]:
    if include_inactive and actor.role.name != "admin":
        raise HTTPException(403, "Архив учётных записей доступен администратору")
    statement = select(User).order_by(User.full_name, User.id)
    if not include_inactive:
        statement = statement.where(User.is_active)
    if search.strip():
        statement = statement.where(
            User.full_name.icontains(search.strip(), autoescape=True)
        )
    if department_id is not None:
        statement = statement.where(User.department_id == department_id)
    if position:
        statement = statement.where(User.position == position)
    return paginate(db, statement, paging, user_card)


@router.get("/users/{user_id}")
def user_details(user_id: EntityId, db: DB, actor: Actor) -> UserCard:
    user = find(db, User, user_id, "Сотрудник не найден")
    if not user.is_active and actor.role.name != "admin":
        raise HTTPException(404, "Сотрудник не найден")
    return user_card(user)


def check_references(db, department_id, manager_id, user_id=None):
    if department_id is not None:
        find(db, Department, department_id, "Отдел не найден")
    if manager_id is None:
        return
    if manager_id == user_id:
        raise HTTPException(409, "Сотрудник не может быть своим руководителем")
    manager = find(db, User, manager_id, "Руководитель не найден")
    if not manager.is_active or manager.role.name not in MANAGERS:
        raise HTTPException(
            400, "Назначьте активного руководителя с правом согласования"
        )


@router.post("/users", status_code=201, tags=["Administration"])
def create_user(body: CreateUser, db: DB, _: Admin) -> UserCard:
    try:
        password_hash = hash_password(body.password.get_secret_value())
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    lock_hierarchy(db)
    check_references(db, body.department_id, body.manager_id)
    role = get_role(db, body.role)
    person = User(
        **body.model_dump(exclude={"password", "role"}),
        password_hash=password_hash,
        role=role,
    )
    db.add(person)
    commit(db)
    return user_card(person)


@router.patch("/users/{user_id}", tags=["Administration"])
def update_user(user_id: EntityId, body: UpdateUser, db: DB, actor: Admin) -> UserCard:
    changes = body.model_dump(exclude_unset=True)
    lock_hierarchy(db)
    user = db.scalar(
        select(User)
        .where(User.id == user_id)
        .with_for_update(of=User)
        .execution_options(populate_existing=True),
    )
    if user is None:
        raise HTTPException(404, "Сотрудник не найден")
    if user_id == actor.id and (
        changes.get("is_active") is False or changes.get("role", "admin") != "admin"
    ):
        raise HTTPException(
            409, "Администратор не может отключить или понизить свою учётную запись"
        )
    if user_id == actor.id and any(
        field in changes and changes[field] != getattr(user, field)
        for field in ("full_name", "email", "phone")
    ):
        raise HTTPException(
            403, "Личные данные собственной учётной записи меняются по заявке"
        )
    if changes.get("department_id", user.department_id) != user.department_id:
        check_references(db, changes["department_id"], None)
    if changes.get("manager_id", user.manager_id) != user.manager_id:
        check_references(
            db,
            None,
            changes["manager_id"],
            user_id,
        )
    role = get_role(db, changes.pop("role")) if "role" in changes else user.role
    if changes.get("is_active") is False:
        db.execute(delete(AuthSession).where(AuthSession.user_id == user_id))
    for field, value in changes.items():
        setattr(user, field, value)
    user.role = role
    commit(db)
    db.expire_all()
    return user_card(user)


@router.get("/departments")
def departments(db: DB, _: Actor) -> list[DepartmentCard]:
    return [
        department_card(item)
        for item in db.scalars(select(Department).order_by(Department.name))
    ]


@router.get("/positions")
def positions(db: DB, _: Actor) -> list[str]:
    return list(
        db.scalars(
            select(User.position)
            .where(User.is_active, User.position != "")
            .distinct()
            .order_by(User.position),
        )
    )


@router.post("/departments", status_code=201, tags=["Administration"])
def create_department(body: DepartmentInput, db: DB, _: Admin) -> DepartmentCard:
    if body.head_id is not None:
        raise HTTPException(
            400, "Сначала создайте отдел и назначьте в него руководителя"
        )
    item = Department(name=body.name)
    db.add(item)
    commit(db)
    return department_card(item)


@router.patch("/departments/{department_id}", tags=["Administration"])
def update_department(
    department_id: EntityId, body: DepartmentInput, db: DB, _: Admin
) -> DepartmentCard:
    lock_hierarchy(db)
    item = find(db, Department, department_id, "Отдел не найден")
    item.name = body.name
    if "head_id" in body.model_fields_set:
        item.head_id = body.head_id
    commit(db)
    db.expire_all()
    return department_card(item)


@router.delete("/departments/{department_id}", status_code=204, tags=["Administration"])
def delete_department(department_id: EntityId, db: DB, _: Admin) -> None:
    lock_hierarchy(db)
    item = find(db, Department, department_id, "Отдел не найден")
    if (
        db.scalar(select(User.id).where(User.department_id == department_id).limit(1))
        is not None
    ):
        raise HTTPException(409, "Сначала переведите сотрудников в другой отдел")
    db.delete(item)
    commit(db)
