"""Notification provider interface and local adapter."""

from __future__ import annotations

from typing import Protocol, runtime_checkable


@runtime_checkable
class NotificationProvider(Protocol):
    def notify(self, recipient: str, subject: str, body: str) -> None:
        ...


class LocalNotificationProvider:
    """Writes notifications to the local log instead of sending email/SNS."""

    def notify(self, recipient: str, subject: str, body: str) -> None:
        print(f"[notification] to={recipient} subject={subject} body={body}")
