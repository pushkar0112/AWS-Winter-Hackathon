"""Shelter rules and shelter-scoped reads."""

from __future__ import annotations

from common.auth import Identity
from common.errors import Forbidden
from models.enums import Role
from models.schemas import ShelterOut
from repositories.shelters import ShelterRepository
from services.mappers import to_shelter


class ShelterService:
    def __init__(self, shelters: ShelterRepository | None = None) -> None:
        self.shelters = shelters or ShelterRepository()

    def list(self, identity: Identity) -> list[ShelterOut]:
        if not identity.is_admin:
            raise Forbidden("Only administrators can list all shelters.")
        return [to_shelter(item) for item in self.shelters.list()]

    def get(self, identity: Identity, shelter_id: str) -> ShelterOut:
        if not identity.is_admin and identity.shelter_id != shelter_id:
            raise Forbidden("You can only view your own shelter.")
        return to_shelter(self.shelters.get(shelter_id))

    def current_shelter(self, identity: Identity) -> ShelterOut:
        if identity.role is not Role.SHELTER:
            raise Forbidden("This view belongs to shelter coordinators.")
        return self.get(identity, identity.require_shelter())
