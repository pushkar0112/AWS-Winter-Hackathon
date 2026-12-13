"""AI allocation provider interface and local adapter."""

from __future__ import annotations

from typing import Protocol, runtime_checkable


@runtime_checkable
class AllocationProvider(Protocol):
    def recommend(self, inventory: list[dict], requests: list[dict]) -> list[dict]:
        ...


class LocalAllocationProvider:
    """Returns an empty recommendation list until Bedrock is connected."""

    def recommend(self, inventory: list[dict], requests: list[dict]) -> list[dict]:
        return []
