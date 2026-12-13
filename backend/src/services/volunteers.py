"""Volunteer roster read model for administrators."""

from __future__ import annotations

from common.auth import Identity
from common.errors import Forbidden
from models.schemas import VolunteerOut
from repositories.deliveries import VolunteerRepository
from services.mappers import to_volunteer


class VolunteerService:
    def __init__(self, volunteers: VolunteerRepository | None = None) -> None:
        self.volunteers = volunteers or VolunteerRepository()

    def list(self, identity: Identity) -> list[VolunteerOut]:
        if not identity.is_admin:
            raise Forbidden("Only administrators can view the volunteer roster.")
        return [to_volunteer(item) for item in self.volunteers.list()]
