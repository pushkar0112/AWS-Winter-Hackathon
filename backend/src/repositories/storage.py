"""Storage interface used by the upload service.

The service depends on this interface, not on S3. That keeps the AWS adapter
and the local adapter interchangeable.
"""

from __future__ import annotations

from typing import Protocol, runtime_checkable


@runtime_checkable
class StorageRepository(Protocol):
    """A private object store that can sign short-lived URLs."""

    @property
    def bucket(self) -> str:
        """A non-empty value means storage is configured."""

    def presign_put(self, key: str, content_type: str) -> str:
        """Return a short-lived URL for a PUT."""

    def presign_get(self, key: str) -> str:
        """Return a short-lived URL for a GET."""

    def head(self, key: str) -> dict | None:
        """Return object metadata, or None when the object is missing."""
