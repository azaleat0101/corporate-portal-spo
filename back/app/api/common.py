from typing import Annotated

from fastapi import Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db import get_db
from app.schemas.portal import Page

DB = Annotated[Session, Depends(get_db)]


class Pagination:
    def __init__(
        self,
        page: Annotated[int, Query(ge=1, le=1000000)] = 1,
        page_size: Annotated[int, Query(ge=1, le=100)] = 20,
    ):
        self.page = page
        self.page_size = page_size


Paging = Annotated[Pagination, Depends()]


def paginate(db, statement, paging, serialize):
    total = db.scalar(
        select(func.count()).select_from(statement.order_by(None).subquery())
    )
    records = db.scalars(
        statement.offset((paging.page - 1) * paging.page_size).limit(paging.page_size),
    )
    return Page(
        items=[serialize(item) for item in records],
        total=total,
        page=paging.page,
        page_size=paging.page_size,
    )


def find(db, model, item_id, message):
    item = db.get(model, item_id)
    if item is None:
        raise HTTPException(404, message)
    return item


def commit(db):
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        messages = {
            "users_email_key": "Сотрудник с таким email уже существует",
            "departments_name_key": "Отдел с таким названием уже существует",
            "ck_user_manager_cycle": "Назначение создаёт цикл руководителей",
            "ck_department_head": "Руководитель должен работать в этом отделе",
        }
        constraint = getattr(exc.orig.diag, "constraint_name", None)
        raise HTTPException(
            409, messages.get(constraint, "Операция конфликтует с данными")
        ) from exc
