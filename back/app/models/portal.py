from datetime import date, datetime

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    String,
    Text,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    pass


class Timestamped:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
    )


class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(32), unique=True)


class Department(Base):
    __tablename__ = "departments"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    head_id: Mapped[int | None] = mapped_column(
        ForeignKey(
            "users.id", name="fk_department_head", use_alter=True, ondelete="SET NULL"
        ),
        index=True,
    )
    head: Mapped["User | None"] = relationship(foreign_keys=[head_id], lazy="joined")


class User(Timestamped, Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint("manager_id != id", name="ck_user_not_own_manager"),
        CheckConstraint("email = lower(email)", name="ck_user_normalized_email"),
        Index("ix_users_position", "position"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    full_name: Mapped[str] = mapped_column(String(160))
    email: Mapped[str] = mapped_column(String(254), unique=True)
    password_hash: Mapped[str] = mapped_column(String(60))
    phone: Mapped[str] = mapped_column(String(40), server_default="")
    position: Mapped[str] = mapped_column(String(120), server_default="")
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"), index=True)
    department_id: Mapped[int | None] = mapped_column(
        ForeignKey("departments.id"), index=True
    )
    manager_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
    )
    is_active: Mapped[bool] = mapped_column(Boolean, server_default="true")
    role: Mapped[Role] = relationship(lazy="joined")
    department: Mapped[Department | None] = relationship(
        foreign_keys=[department_id], lazy="joined"
    )
    manager: Mapped["User | None"] = relationship(remote_side=[id], lazy="selectin")


class AuthSession(Base):
    __tablename__ = "auth_sessions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), index=True
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True)


class News(Timestamped, Base):
    __tablename__ = "news"
    __table_args__ = (Index("ix_news_created_id", "created_at", "id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    content: Mapped[str] = mapped_column(Text)
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    author: Mapped[User] = relationship(lazy="joined")


class Comment(Base):
    __tablename__ = "comments"
    __table_args__ = (
        Index("ix_comments_news_created_id", "news_id", "created_at", "id"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    news_id: Mapped[int] = mapped_column(ForeignKey("news.id", ondelete="CASCADE"))
    author_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    content: Mapped[str] = mapped_column(String(2000))
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    author: Mapped[User] = relationship(lazy="joined")


class Request(Base):
    __tablename__ = "requests"
    __table_args__ = (
        CheckConstraint("type IN ('leave', 'profile_change')", name="ck_request_type"),
        CheckConstraint(
            "status IN ('pending', 'approved', 'rejected')", name="ck_request_status"
        ),
        CheckConstraint(
            "approver_id != employee_id", name="ck_request_not_own_approver"
        ),
        CheckConstraint(
            "decided_by_id != employee_id", name="ck_request_not_own_decider"
        ),
        CheckConstraint(
            "(status = 'pending' AND decided_at IS NULL AND decided_by_id IS NULL) OR "
            "(status <> 'pending' AND decided_at IS NOT NULL AND decided_by_id IS NOT NULL)",
            name="ck_request_decision",
        ),
        Index("ix_requests_employee_created", "employee_id", "created_at"),
        Index("ix_requests_approver_status", "approver_id", "status"),
        Index("ix_requests_status_created", "status", "created_at"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    approver_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    decided_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("users.id"), index=True
    )
    type: Mapped[str] = mapped_column(String(24))
    status: Mapped[str] = mapped_column(String(12), server_default="pending")
    comment: Mapped[str] = mapped_column(String(2000), server_default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    employee: Mapped[User] = relationship(foreign_keys=[employee_id], lazy="joined")
    approver: Mapped[User | None] = relationship(
        foreign_keys=[approver_id], lazy="joined"
    )
    leave: Mapped["LeaveDetails | None"] = relationship(
        cascade="all, delete-orphan", lazy="joined"
    )
    profile_change: Mapped["ProfileChangeDetails | None"] = relationship(
        cascade="all, delete-orphan",
        lazy="joined",
    )


class LeaveDetails(Base):
    __tablename__ = "leave_details"
    __table_args__ = (
        CheckConstraint("end_date >= start_date", name="ck_leave_dates"),
        CheckConstraint(
            "leave_type IN ('vacation', 'sick_leave')", name="ck_leave_type"
        ),
    )
    request_id: Mapped[int] = mapped_column(
        ForeignKey("requests.id", ondelete="CASCADE"), primary_key=True
    )
    leave_type: Mapped[str] = mapped_column(String(16))
    start_date: Mapped[date] = mapped_column(Date)
    end_date: Mapped[date] = mapped_column(Date)


class ProfileChangeDetails(Base):
    __tablename__ = "profile_change_details"
    __table_args__ = (
        CheckConstraint(
            "field_name IN ('full_name', 'email', 'phone')", name="ck_profile_field"
        ),
    )
    request_id: Mapped[int] = mapped_column(
        ForeignKey("requests.id", ondelete="CASCADE"), primary_key=True
    )
    field_name: Mapped[str] = mapped_column(String(24))
    old_value: Mapped[str] = mapped_column(String(254))
    new_value: Mapped[str] = mapped_column(String(254))
