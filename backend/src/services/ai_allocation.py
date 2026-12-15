"""AI allocation provider interface and local adapter.

The scoring engine and hard constraints remain independent of this provider.
This provider only explains deterministic results produced by the engine.
"""

from __future__ import annotations

from typing import Any, Mapping, Protocol, runtime_checkable


@runtime_checkable
class AllocationProvider(Protocol):
    """Compatibility interface retained from Phase 8."""

    def recommend(self, inventory: list[dict], requests: list[dict]) -> list[dict]:
        ...


@runtime_checkable
class ExplanationProvider(Protocol):
    def explain(self, recommendation: Mapping[str, Any], context: Mapping[str, Any]) -> str:
        ...


class LocalExplanationProvider:
    """Deterministic explanation for an allocation recommendation."""

    def explain(self, recommendation: Mapping[str, Any], context: Mapping[str, Any]) -> str:
        shelter_name = str(recommendation.get("shelterName", "the shelter"))
        category = str(recommendation.get("category", "items"))
        recommended = recommendation.get("recommendedQuantity", 0)
        requested = recommendation.get("requestedQuantity", 0)
        score = recommendation.get("priorityScore", 0)
        center = recommendation.get("inventoryCenter", "the hub")
        omitted = list(recommendation.get("missingInformation", []))
        warnings = list(recommendation.get("warnings", []))

        parts = [
            f"Allocate {recommended} of {requested} requested {category} units from {center} to {shelter_name}.",
            f"Priority score is {score}/100 from urgency, supply shortage, waiting time, beneficiary impact and geographic feasibility where data is available.",
        ]
        if omitted:
            parts.append("Missing data: " + ", ".join(omitted) + ".")
        if warnings:
            parts.append("Warnings: " + " ".join(warnings))
        return " ".join(parts)


class LocalAllocationProvider:
    """Phase 8 compatibility adapter. Delegates to the deterministic engine."""

    def __init__(self) -> None:
        from services.allocations import AllocationEngine

        self.engine = AllocationEngine()

    def recommend(
        self,
        inventory: list[dict],
        requests: list[dict],
        shelters: list[dict] | None = None,
    ) -> list[dict]:
        recommendations, _ = self.engine.generate(requests, shelters or [], inventory)
        return recommendations
