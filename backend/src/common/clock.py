"""Time helpers. Dates are stored as ISO strings so DynamoDB stays simple."""

from __future__ import annotations

from datetime import date, datetime, timezone


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    return utc_now().isoformat(timespec="seconds")


def today_iso() -> str:
    return utc_now().date().isoformat()


def display_timestamp(value: datetime | None = None) -> str:
    """Format used by delivery completion values in the UI."""

    moment = value or utc_now()
    return moment.strftime("%Y-%m-%d %H:%M")


def parse_iso_date(value: str) -> date:
    return date.fromisoformat(value)
