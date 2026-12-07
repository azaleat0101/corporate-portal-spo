from datetime import date

import pytest
from pydantic import ValidationError

from app.schemas.portal import LeaveInput, ProfileInput, UpdateUser, normalize_email


def test_email_is_normalized():
    assert normalize_email("  Staff@Portal.Test ") == "staff@portal.test"


@pytest.mark.parametrize(
    "value", ["missing-domain", "staff@@portal.test", "staff@portal"]
)
def test_invalid_email_rejected(value):
    with pytest.raises(ValueError, match="корректный email"):
        normalize_email(value)


def test_same_day_sick_leave_is_valid():
    leave = LeaveInput(
        leave_type="sick_leave", start_date="2027-01-03", end_date="2027-01-03"
    )
    assert leave.end_date == date(2027, 1, 3)


def test_user_can_request_only_supported_fields():
    with pytest.raises(ValidationError):
        ProfileInput(field_name="department_id", new_value="2")
    assert (
        ProfileInput(field_name="phone", new_value="  +7 000 111-22-33  ").new_value
        == "+7 000 111-22-33"
    )


def test_update_distinguishes_omitted_and_cleared_references():
    assert UpdateUser(manager_id=None).model_dump(exclude_unset=True) == {
        "manager_id": None
    }
    with pytest.raises(ValidationError):
        UpdateUser(full_name=None)
