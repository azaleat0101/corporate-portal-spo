from datetime import date, datetime
from typing import Annotated, Literal

from email_validator import EmailNotValidError, validate_email
from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    StringConstraints,
    model_validator,
)

RoleName = Literal["employee", "department_head", "senior_manager", "admin"]
ProfileField = Literal["full_name", "email", "phone"]
Status = Literal["pending", "approved", "rejected"]
LeaveType = Literal["vacation", "sick_leave"]
Name = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)
]
Phone = Annotated[str, StringConstraints(strip_whitespace=True, max_length=40)]
Position = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
DepartmentName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)
]
CommentText = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=2000)
]
DecisionText = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
EntityId = Annotated[int, Field(gt=0, le=2147483647)]


def normalize_email(value: str) -> str:
    try:
        # RFC 2606 .test addresses are used only for local demo and tests.
        email = validate_email(
            value.strip(),
            check_deliverability=False,
            test_environment=True,
        ).normalized.lower()
    except EmailNotValidError as exc:
        raise ValueError("Укажите корректный email") from exc
    if len(email) > 254:
        raise ValueError("Email слишком длинный")
    return email


Email = Annotated[str, AfterValidator(normalize_email)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Login(Input):
    email: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)
    ]
    password: SecretStr = Field(min_length=1, max_length=72)


class CreateUser(Input):
    full_name: Name
    email: Email
    password: SecretStr = Field(min_length=8, max_length=72)
    phone: Phone = ""
    position: Position = ""
    role: RoleName
    department_id: EntityId | None = None
    manager_id: EntityId | None = None


class UpdateUser(Input):
    full_name: Name | None = None
    email: Email | None = None
    phone: Phone | None = None
    position: Position | None = None
    role: RoleName | None = None
    department_id: EntityId | None = None
    manager_id: EntityId | None = None
    is_active: bool | None = None

    @model_validator(mode="after")
    def check_nullable_fields(self):
        for field in self.model_fields_set - {"department_id", "manager_id"}:
            if getattr(self, field) is None:
                raise ValueError(f"Поле {field} не может быть пустым")
        return self


class DepartmentInput(Input):
    name: DepartmentName
    head_id: EntityId | None = None


class DepartmentCard(Output):
    id: int
    name: str
    head_id: int | None
    head_name: str | None


class UserCard(Output):
    id: int
    full_name: str
    email: str
    phone: str
    position: str
    role: RoleName
    role_name: str
    department_id: int | None
    department_name: str | None
    manager_id: int | None
    manager_name: str | None
    manager_can_approve: bool
    is_active: bool


class LoginResult(Output):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserCard


class NewsInput(Input):
    title: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
    ]
    content: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=50000)
    ]


class CommentInput(Input):
    content: CommentText


class CommentCard(Output):
    id: int
    news_id: int
    author_id: int
    author_name: str
    content: str
    created_at: datetime


class NewsCard(Output):
    id: int
    author_id: int
    author_name: str
    title: str
    content: str
    created_at: datetime
    updated_at: datetime
    comments_count: int


class NewsDetail(NewsCard):
    comments: list[CommentCard]


class Page[T](Output):
    items: list[T]
    total: int
    page: int
    page_size: int


class LeaveInput(Input):
    leave_type: LeaveType
    start_date: date
    end_date: date

    @model_validator(mode="after")
    def check_dates(self):
        if self.end_date < self.start_date:
            raise ValueError("Дата окончания должна быть не раньше даты начала")
        return self


class ProfileInput(Input):
    field_name: ProfileField
    new_value: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=254)
    ]

    @model_validator(mode="after")
    def check_value(self):
        if self.field_name == "email":
            self.new_value = normalize_email(self.new_value)
        limit = {"full_name": 160, "phone": 40, "email": 254}[self.field_name]
        if len(self.new_value) > limit:
            raise ValueError(f"Допустимо не более {limit} символов")
        return self


class Decision(Input):
    comment: DecisionText = ""


class LeaveCard(Output):
    leave_type: LeaveType
    start_date: date
    end_date: date


class ProfileCard(Output):
    field_name: ProfileField
    old_value: str
    new_value: str


class RequestCard(Output):
    id: int
    employee_id: int
    employee_name: str
    employee_position: str
    employee_department: str | None
    approver_id: int | None
    approver_name: str | None
    decided_by_id: int | None
    type: Literal["leave", "profile_change"]
    status: Status
    comment: str
    created_at: datetime
    decided_at: datetime | None
    leave: LeaveCard | None
    profile_change: ProfileCard | None
