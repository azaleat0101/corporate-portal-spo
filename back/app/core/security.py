from datetime import UTC, datetime, timedelta
from typing import Annotated
from uuid import uuid4

import bcrypt
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import delete

from app.api.common import DB
from app.core.config import settings
from app.models.portal import AuthSession, User

ROLE_LABELS = {
    "employee": "Сотрудник",
    "department_head": "Руководитель отдела",
    "senior_manager": "Вышестоящий руководитель",
    "admin": "Администратор",
}
MANAGERS = {"department_head", "senior_manager", "admin"}
bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]
ALGORITHM = "HS256"


def hash_password(password: str) -> str:
    raw = password.encode()
    if not 8 <= len(raw) <= 72:
        raise ValueError("Пароль должен содержать от 8 до 72 байт UTF-8")
    return bcrypt.hashpw(raw, bcrypt.gensalt()).decode()


# Checking a hash for unknown users reduces login timing differences.
DUMMY_HASH = bcrypt.hashpw(b"unused-password", bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    raw = password.encode()
    return len(raw) <= 72 and bcrypt.checkpw(raw, password_hash.encode())


def issue_token(db, user):
    now = datetime.now(UTC)
    expiration = now + timedelta(minutes=settings.access_token_expire_minutes)
    session_id = uuid4().hex
    db.execute(delete(AuthSession).where(AuthSession.expires_at <= now))
    db.add(AuthSession(id=session_id, user_id=user.id, expires_at=expiration))
    token = jwt.encode(
        {"sub": str(user.id), "jti": session_id, "iat": now, "exp": expiration},
        settings.secret_key.get_secret_value(),
        algorithm=ALGORITHM,
    )
    db.commit()
    return token


def unauthorized():
    return HTTPException(
        401, "Требуется действующая авторизация", headers={"WWW-Authenticate": "Bearer"}
    )


def session_token(db: DB, credentials: Credentials) -> AuthSession:
    if credentials is None:
        raise unauthorized()
    try:
        claims = jwt.decode(
            credentials.credentials,
            settings.secret_key.get_secret_value(),
            algorithms=[ALGORITHM],
            options={"require": ["sub", "jti", "iat", "exp"]},
        )
        user_id = int(claims["sub"])
        token_id = claims["jti"]
        if not isinstance(token_id, str) or len(token_id) != 32:
            raise ValueError
    except (jwt.InvalidTokenError, ValueError, TypeError) as exc:
        raise unauthorized() from exc
    session = db.get(AuthSession, token_id)
    if (
        session is None
        or session.user_id != user_id
        or session.expires_at <= datetime.now(UTC)
    ):
        raise unauthorized()
    return session


ActiveSession = Annotated[AuthSession, Depends(session_token)]


def current_user(db: DB, active_session: ActiveSession) -> User:
    user = db.get(User, active_session.user_id)
    if user is None or not user.is_active:
        raise unauthorized()
    return user


Actor = Annotated[User, Depends(current_user)]


def require_role(*permitted):
    def check(user: Actor) -> User:
        if user.role.name not in permitted:
            raise HTTPException(403, "Недостаточно прав")
        return user

    return Depends(check)


Admin = Annotated[User, require_role("admin")]
Manager = Annotated[User, require_role(*sorted(MANAGERS))]
