import os
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from statistics import median, quantiles
from threading import Barrier
from time import perf_counter
from uuid import uuid4

import jwt
import pytest
from sqlalchemy import insert, select

pytestmark = pytest.mark.skipif(
    os.environ.get("PORTAL_LOAD_TEST") != "1",
    reason="Enable separately with PORTAL_LOAD_TEST=1",
)


def test_typical_reads_100_active_users(client, tokens):
    from app.core.config import settings
    from app.db import SessionLocal
    from app.models.portal import AuthSession, Role, User

    workers = 100
    with SessionLocal.begin() as db:
        role_id = db.scalar(select(Role.id).where(Role.name == "employee"))
        sample = db.scalar(select(User).where(User.email == "employee@portal.test"))
        user_ids = list(
            db.scalars(
                insert(User).returning(User.id),
                [
                    {
                        "full_name": f"Тест нагрузки {number:03}",
                        "email": f"load-{number}@portal.test",
                        "password_hash": sample.password_hash,
                        "role_id": role_id,
                        "manager_id": sample.manager_id,
                        "department_id": sample.department_id,
                    }
                    for number in range(476)
                ],
            )
        )

        from app.models.portal import LeaveDetails, Request

        request_ids = list(
            db.scalars(
                insert(Request).returning(Request.id),
                [
                    {
                        "employee_id": uid,
                        "approver_id": sample.manager_id,
                        "type": "leave",
                    }
                    for uid in user_ids
                ],
            )
        )
        from datetime import date

        db.execute(
            insert(LeaveDetails),
            [
                {
                    "request_id": request_id,
                    "leave_type": "vacation",
                    "start_date": date(2027, 2, 1),
                    "end_date": date(2027, 2, 5),
                }
                for request_id in request_ids
            ],
        )
        now = datetime.now(UTC)
        expires_at = now + timedelta(minutes=5)
        sessions = [
            {"id": uuid4().hex, "user_id": uid, "expires_at": expires_at}
            for uid in user_ids[:workers]
        ]
        db.execute(insert(AuthSession), sessions)

    credentials = [
        {
            "Authorization": "Bearer "
            + jwt.encode(
                {
                    "sub": str(item["user_id"]),
                    "jti": item["id"],
                    "iat": now,
                    "exp": expires_at,
                },
                settings.secret_key.get_secret_value(),
                algorithm="HS256",
            )
        }
        for item in sessions
    ]

    endpoints = (
        "/users?page_size=20",
        "/news?page_size=4",
        "/auth/me",
        "/requests/mine",
    )
    barrier = Barrier(workers)

    def visit(headers):
        barrier.wait()
        elapsed = []
        for path in endpoints:
            start = perf_counter()
            response = client.get(path, headers=headers)
            elapsed.append((perf_counter() - start) * 1000)
            assert response.status_code == 200
        return elapsed

    with ThreadPoolExecutor(max_workers=workers) as pool:
        results = list(pool.map(visit, credentials))
    for endpoint, sample in zip(endpoints, zip(*results, strict=True), strict=True):
        p95 = quantiles(sample, n=20, method="inclusive")[18]
        print(
            f"{endpoint} n={len(sample)} p50={median(sample):.0f}ms p95={p95:.0f}ms max={max(sample):.0f}ms"
        )
