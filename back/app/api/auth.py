from fastapi import APIRouter, HTTPException
from sqlalchemy import select

from app.api.common import DB
from app.api.people import user_card
from app.core.security import (
    DUMMY_HASH,
    ActiveSession,
    Actor,
    issue_token,
    verify_password,
)
from app.models.portal import User
from app.schemas.portal import Login, LoginResult, UserCard

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/login")
def login(body: Login, db: DB) -> LoginResult:
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    valid = verify_password(
        body.password.get_secret_value(), user.password_hash if user else DUMMY_HASH
    )
    if user is None or not valid:
        raise HTTPException(
            401, "Неверный email или пароль", headers={"WWW-Authenticate": "Bearer"}
        )
    user = db.scalar(
        select(User)
        .where(User.id == user.id)
        .with_for_update(of=User)
        .execution_options(populate_existing=True),
    )
    if user is None or not user.is_active:
        raise HTTPException(403, "Учётная запись отключена")
    return LoginResult(access_token=issue_token(db, user), user=user_card(user))


@router.get("/me")
def me(user: Actor) -> UserCard:
    return user_card(user)


@router.post("/logout", status_code=204)
def logout(db: DB, session: ActiveSession, _: Actor) -> None:
    db.delete(session)
    db.commit()
