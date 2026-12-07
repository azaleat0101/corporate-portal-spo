import argparse
from datetime import UTC, date, datetime, timedelta
from getpass import getpass

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from app.core.config import settings
from app.core.security import hash_password
from app.db import SessionLocal
from app.models.portal import (
    Comment,
    Department,
    LeaveDetails,
    News,
    ProfileChangeDetails,
    Request,
    Role,
    User,
)
from app.schemas.portal import normalize_email


def bootstrap_admin(email, full_name, password):
    with SessionLocal.begin() as db:
        role_id = db.scalar(select(Role.id).where(Role.name == "admin"))
        if role_id is None:
            raise ValueError("Сначала примените миграции")
        result = db.execute(
            insert(User)
            .values(
                full_name=full_name,
                email=normalize_email(email),
                password_hash=hash_password(password),
                role_id=role_id,
            )
            .on_conflict_do_nothing(index_elements=["email"])
            .returning(User.id),
        ).scalar_one_or_none()
        if result is None:
            raise ValueError("Такая учётная запись уже существует")
    print("Учётная запись администратора создана")


def seed_demo():
    if not settings.demo_mode:
        raise ValueError(
            "Для загрузки демоданных установите DEMO_MODE=true в локальном окружении"
        )

    with SessionLocal.begin() as db:
        from app.api.people import lock_hierarchy

        lock_hierarchy(db)
        marker = "demo: Первый выпуск корпоративного портала"
        if db.scalar(
            select(User.id).where(User.email == "admin@portal.test")
        ) or db.scalar(
            select(News.id).where(
                News.title == marker,
                News.author_id.in_(
                    select(User.id).where(User.email.like("%@portal.test")),
                ),
            ),
        ):
            print("Демонстрационные данные уже загружены")
            return

        password_hash = hash_password("portal123")
        roles = {role.name: role for role in db.scalars(select(Role))}
        if len(roles) != 4:
            raise ValueError("Сначала примените миграции")
        departments = [
            Department(name=name)
            for name in ("Разработка", "Аналитика", "Поддержка", "Кадры", "Операции")
        ]
        db.add_all(departments)

        def person(login, name, job, role, department, manager=None):
            user = User(
                email=f"{login}@portal.test",
                full_name=name,
                position=job,
                role=roles[role],
                department=departments[department],
                manager=manager,
                password_hash=password_hash,
                phone=f"+7 000 000-{department + 10:02d}-{len(db.new) % 100:02d}",
            )
            db.add(user)
            return user

        admin = person("admin", "Орлов Павел", "Администратор портала", "admin", 3)
        senior = person(
            "senior",
            "Иванова Мария",
            "Директор по продукту",
            "senior_manager",
            4,
            admin,
        )
        senior2 = person(
            "senior2",
            "Соколова Анна",
            "Директор по операциям",
            "senior_manager",
            4,
            admin,
        )
        heads = [
            person(
                "head",
                "Петров Алексей",
                "Руководитель разработки",
                "department_head",
                0,
                senior,
            ),
            person(
                "head2",
                "Громова Ирина",
                "Руководитель аналитики",
                "department_head",
                1,
                senior,
            ),
            person(
                "head3",
                "Власов Никита",
                "Руководитель поддержки",
                "department_head",
                2,
                senior2,
            ),
        ]
        names = (
            "Козлов Игорь",
            "Лебедева Полина",
            "Морозов Артём",
            "Юдина Дарья",
            "Климова Алёна",
            "Шаров Лев",
            "Маслова Вера",
            "Зорин Матвей",
            "Тихонова Ольга",
            "Рыбаков Денис",
            "Белов Михаил",
            "Волкова Елена",
            "Поляков Семён",
            "Савина Нина",
            "Дорофеева Юлия",
            "Киселёв Олег",
            "Серов Кирилл",
            "Фомина Нелли",
        )
        jobs = ("Инженер", "Аналитик", "Специалист поддержки")
        employees = [
            person(
                "employee" if i == 0 else f"employee{i + 1}",
                name,
                jobs[i % 3],
                "employee",
                i % 3,
                heads[i % 3],
            )
            for i, name in enumerate(names)
        ]
        db.flush()
        for department, head in zip(departments[:3], heads, strict=True):
            department.head_id = head.id
        departments[3].head_id = admin.id
        departments[4].head_id = senior.id

        now = datetime.now(UTC)
        titles = (
            marker,
            "График внутренних семинаров",
            "Обновление памятки для сотрудников",
            "Результаты опроса о рабочих инструментах",
            "Открыта запись на обучение",
            "Регламент работы службы поддержки",
            "Итоги встречи команд",
            "Обновление базы знаний",
            "Подготовка квартальной встречи",
            "Как оформить заявку на отпуск",
            "Программа наставничества",
            "План работ на месяц",
        )
        articles = [
            News(
                title=title,
                content=f"{title.removeprefix('demo: ')}. "
                "Организационные вопросы можно обсудить в комментариях.",
                author=heads[i % 3],
                created_at=now - timedelta(days=i),
                updated_at=now - timedelta(days=i),
            )
            for i, title in enumerate(titles)
        ]
        db.add_all(articles)
        db.flush()
        for i in range(24):
            db.add(
                Comment(
                    news_id=articles[i % len(articles)].id,
                    author=employees[i % len(employees)],
                    content=("Спасибо за информацию.", "Передам информацию коллегам.")[
                        i // len(articles)
                    ],
                    created_at=articles[i % len(articles)].created_at
                    + timedelta(minutes=i + 1),
                )
            )

        for i in range(30):
            employee = employees[i % len(employees)] if i < 27 else heads[i - 27]
            status = ("pending", "approved", "rejected")[i % 3] if i < 27 else "pending"
            change_profile = i % 4 == 2 or i % 4 == 3
            approver = employee.manager
            created = now - timedelta(days=30 - i)
            item = Request(
                employee=employee,
                approver=approver,
                type="profile_change" if change_profile else "leave",
                status=status,
                created_at=created,
                decided_at=created + timedelta(hours=5)
                if status != "pending"
                else None,
                decided_by_id=(admin if i == 1 else approver).id
                if status != "pending"
                else None,
                comment="Уточните данные и подайте заявку повторно."
                if status == "rejected"
                else "",
            )
            if change_profile:
                phone = f"+7 000 111-22-{i:02d}"
                item.profile_change = ProfileChangeDetails(
                    field_name="phone",
                    old_value=employee.phone,
                    new_value=phone,
                )
                if status == "approved":
                    employee.phone = phone
            else:
                start = date.today() + timedelta(days=i + 1)
                item.leave = LeaveDetails(
                    leave_type="vacation" if i % 2 == 0 else "sick_leave",
                    start_date=start,
                    end_date=start + timedelta(days=4),
                )
            db.add(item)

    print(
        "Загружены 5 отделов, 24 пользователя, 12 новостей, 24 комментария и 30 заявок"
    )


def main():
    parser = argparse.ArgumentParser(
        description="Служебные команды корпоративного портала"
    )
    commands = parser.add_subparsers(dest="command", required=True)
    admin = commands.add_parser("create-admin")
    admin.add_argument("email")
    admin.add_argument("full_name")
    commands.add_parser("seed-demo")
    args = parser.parse_args()
    try:
        if args.command == "seed-demo":
            seed_demo()
        else:
            password = getpass("Пароль администратора: ")
            if password != getpass("Повторите пароль: "):
                raise ValueError("Пароли не совпадают")
            bootstrap_admin(args.email, args.full_name, password)
    except ValueError as exc:
        parser.exit(1, f"{exc}\n")


if __name__ == "__main__":
    main()
