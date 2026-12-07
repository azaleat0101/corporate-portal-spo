from datetime import UTC, datetime

from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.api.common import DB, Paging, commit, paginate
from app.core.security import MANAGERS, Actor, Admin, Manager
from app.models.portal import LeaveDetails, ProfileChangeDetails, Request, User
from app.schemas.portal import (
    Decision,
    EntityId,
    LeaveInput,
    Page,
    ProfileInput,
    RequestCard,
    Status,
)

router = APIRouter(prefix="/requests", tags=["Requests"])


def request_card(item):
    return RequestCard(
        id=item.id,
        employee_id=item.employee_id,
        employee_name=item.employee.full_name,
        employee_position=item.employee.position,
        employee_department=item.employee.department.name
        if item.employee.department
        else None,
        approver_id=item.approver_id,
        approver_name=item.approver.full_name if item.approver else None,
        decided_by_id=item.decided_by_id,
        type=item.type,
        status=item.status,
        comment=item.comment,
        created_at=item.created_at,
        decided_at=item.decided_at,
        leave=item.leave,
        profile_change=item.profile_change,
    )


def history():
    return select(Request).order_by(Request.created_at.desc(), Request.id.desc())


@router.get("/mine")
def mine(db: DB, actor: Actor) -> list[RequestCard]:
    return [
        request_card(item)
        for item in db.scalars(history().where(Request.employee_id == actor.id))
    ]


@router.get("/inbox")
def inbox(db: DB, actor: Manager) -> list[RequestCard]:
    query = history().where(
        Request.status == "pending", Request.employee_id != actor.id
    )
    if actor.role.name != "admin":
        query = query.where(Request.approver_id == actor.id)
    return [request_card(item) for item in db.scalars(query)]


@router.get("")
def all_requests(
    db: DB, _: Admin, paging: Paging, status: Status | None = None
) -> Page[RequestCard]:
    query = history()
    if status is not None:
        query = query.where(Request.status == status)
    return paginate(db, query, paging, request_card)


def new_request(actor, request_type):
    manager = actor.manager
    if manager is not None and (
        not manager.is_active or manager.role.name not in MANAGERS
    ):
        manager = None
    return Request(employee=actor, approver=manager, type=request_type)


@router.post("/leave", status_code=201)
def create_leave(body: LeaveInput, db: DB, actor: Actor) -> RequestCard:
    item = new_request(actor, "leave")
    item.leave = LeaveDetails(**body.model_dump())
    db.add(item)
    commit(db)
    return request_card(item)


def check_email_available(db, user_id, email):
    existing = db.scalar(select(User.id).where(User.email == email, User.id != user_id))
    if existing is not None:
        raise HTTPException(409, "Сотрудник с таким email уже существует")


@router.post("/profile-change", status_code=201)
def create_profile_change(body: ProfileInput, db: DB, actor: Actor) -> RequestCard:
    if body.field_name == "email":
        check_email_available(db, actor.id, body.new_value)
    old_value = getattr(actor, body.field_name)
    if old_value == body.new_value:
        raise HTTPException(400, "Новое значение совпадает с текущим")
    item = new_request(actor, "profile_change")
    item.profile_change = ProfileChangeDetails(
        field_name=body.field_name,
        old_value=old_value,
        new_value=body.new_value,
    )
    db.add(item)
    commit(db)
    return request_card(item)


def decide(request_id, body, db, actor, status):
    item = db.scalar(
        select(Request).where(Request.id == request_id).with_for_update(of=Request),
    )
    if item is None:
        raise HTTPException(404, "Заявка не найдена")
    if actor.id == item.employee_id or (
        actor.role.name != "admin" and actor.id != item.approver_id
    ):
        raise HTTPException(403, "Вы не можете принять решение по этой заявке")
    if item.status != "pending":
        raise HTTPException(409, "По заявке уже принято решение")
    if status == "approved" and item.profile_change is not None:
        change = item.profile_change
        employee = db.scalar(
            select(User)
            .where(User.id == item.employee_id)
            .with_for_update(of=User)
            .execution_options(populate_existing=True),
        )
        if getattr(employee, change.field_name) != change.old_value:
            raise HTTPException(409, "Значение поля изменилось после подачи заявки")
        if change.field_name == "email":
            check_email_available(db, employee.id, change.new_value)
        setattr(employee, change.field_name, change.new_value)
    item.status = status
    item.comment = body.comment
    item.decided_by_id = actor.id
    item.decided_at = datetime.now(UTC)
    commit(db)
    return request_card(item)


@router.post("/{request_id}/approve")
def approve(
    request_id: EntityId, body: Decision, db: DB, actor: Manager
) -> RequestCard:
    return decide(request_id, body, db, actor, "approved")


@router.post("/{request_id}/reject")
def reject(request_id: EntityId, body: Decision, db: DB, actor: Manager) -> RequestCard:
    return decide(request_id, body, db, actor, "rejected")
