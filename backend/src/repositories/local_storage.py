"""Local file storage adapter.

This adapter stores donation images on the developer's machine and serves them
through the local dev server. It implements the same interface as the S3
adapter, so the upload flow works without AWS.
"""

from __future__ import annotations

import mimetypes
import os
from pathlib import Path
from typing import Any
from urllib.parse import quote

from common.config import get_settings

_MISSING = object()


class LocalStorageRepository:
    def __init__(self, root: str | None = None) -> None:
        settings = get_settings()
        self.root = Path(root or settings.local_storage_dir or ".local/storage")
        self.root.mkdir(parents=True, exist_ok=True)
        self.base_url = settings.local_storage_base_url or "http://127.0.0.1:8080/v1"
        self.bucket = "local"

    @property
    def client(self) -> None:
        return None

    def _path(self, key: str) -> Path:
        return self.root / key

    def presign_put(self, key: str, content_type: str) -> str:
        # The local dev server accepts a PUT on this URL and stores the bytes.
        return f"{self.base_url}/files/{quote(key, safe='/')}"

    def presign_get(self, key: str) -> str:
        return f"{self.base_url}/files/{quote(key, safe='/')}"

    def head(self, key: str) -> dict[str, Any] | None:
        path = self._path(key)
        if not path.is_file():
            return None
        content_type = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
        return {"ContentType": content_type, "ContentLength": path.stat().st_size}
