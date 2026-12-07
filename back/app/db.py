from collections.abc import AsyncIterator

import anyio
from fastapi import Request
from sqlalchemy import URL, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings

database_url = (
    str(settings.database_url)
    if settings.database_url
    else URL.create(
        "postgresql+psycopg",
        username=settings.db_user,
        password=settings.db_password.get_secret_value(),
        host=settings.db_host,
        port=settings.db_port,
        database=settings.db_name,
    )
)
DB_CONNECTIONS = 15
engine = create_engine(
    database_url,
    pool_size=DB_CONNECTIONS,
    max_overflow=0,
    pool_pre_ping=True,
    hide_parameters=True,
    connect_args={"connect_timeout": 5},
)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


async def get_db(request: Request) -> AsyncIterator[Session]:
    # Queue before taking a worker thread. Requests that hold connections
    # must still be able to run their synchronous handlers and release them.
    async with request.app.state.db_slots:
        db = SessionLocal()
        try:
            yield db
        finally:
            await anyio.to_thread.run_sync(db.close)
