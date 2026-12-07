import logging
from contextlib import asynccontextmanager

import anyio
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api import auth, news, people, requests
from app.api.common import DB
from app.db import DB_CONNECTIONS, engine

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.db_slots = anyio.CapacityLimiter(DB_CONNECTIONS)
    yield
    await anyio.to_thread.run_sync(engine.dispose)


app = FastAPI(title="Corporate Portal API", version="1.0", lifespan=lifespan)
for group in (auth, people, news, requests):
    app.include_router(group.router)


@app.exception_handler(RequestValidationError)
async def invalid_input(_: Request, exc: RequestValidationError):
    # Do not echo request input (it may contain a password).
    return JSONResponse(
        status_code=422,
        content={
            "detail": [
                {"loc": error["loc"], "msg": error["msg"], "type": error["type"]}
                for error in exc.errors()
            ]
        },
    )


@app.get("/health", tags=["Health"])
@app.get("/", include_in_schema=False)
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.get(
    "/ready", tags=["Health"], responses={503: {"description": "Database unavailable"}}
)
def readiness(db: DB) -> dict[str, str]:
    try:
        db.execute(text("SELECT 1 FROM roles LIMIT 1"))
    except SQLAlchemyError:
        logger.warning("Readiness check could not query the database")
        return JSONResponse(status_code=503, content={"status": "unavailable"})
    return {"status": "ready"}
