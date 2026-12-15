"""Environment-driven configuration.

No AWS credentials are read here. boto3 resolves credentials from the Lambda
execution role or from the developer's local AWS profile.
"""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Mapping

DEFAULT_PREFIX = "blanket-run"
VALID_ENVIRONMENTS = {"local", "test", "dev", "staging", "prod"}
DEFAULT_MAX_UPLOAD_BYTES = 5 * 1024 * 1024
DEFAULT_UPLOAD_EXPIRY_SECONDS = 300


def _int_env(source: Mapping[str, str], name: str, default: int) -> int:
    raw = source.get(name)
    if raw is None or raw == "":
        return default
    try:
        return int(raw)
    except ValueError:
        return default


class Settings:
    """Immutable view of the environment for one cold start."""

    def __init__(self, env: Mapping[str, str] | None = None) -> None:
        source = env if env is not None else os.environ

        self.environment = source.get("ENVIRONMENT", "local").strip().lower()
        self.log_level = source.get("LOG_LEVEL", "INFO").upper()
        self.region = (
            source.get("AWS_REGION")
            or source.get("AWS_DEFAULT_REGION")
            or "us-east-1"
        )
        self.cors_origin = source.get("CORS_ALLOW_ORIGIN", "http://localhost:3000")
        self.dynamodb_endpoint_url = source.get("DYNAMODB_ENDPOINT_URL") or None
        self.allow_dev_auth = source.get("ALLOW_DEV_AUTH", "false").strip().lower() == "true"

        # Cognito values used for defence-in-depth token checks. API Gateway
        # already validates the signature, issuer, audience and expiry.
        self.cognito_client_id = source.get("COGNITO_CLIENT_ID") or None
        self.cognito_issuer = source.get("COGNITO_ISSUER") or None
        self.allow_custom_role_claim = (
            source.get("ALLOW_CUSTOM_ROLE_CLAIM", "false").strip().lower() == "true"
        )

        self.table_donations = source.get("TABLE_DONATIONS", f"{DEFAULT_PREFIX}-donations")
        self.table_shelters = source.get("TABLE_SHELTERS", f"{DEFAULT_PREFIX}-shelters")
        self.table_collection_centers = source.get(
            "TABLE_COLLECTION_CENTERS", f"{DEFAULT_PREFIX}-collection-centers"
        )
        self.table_requests = source.get("TABLE_REQUESTS", f"{DEFAULT_PREFIX}-requests")
        self.table_inventory = source.get("TABLE_INVENTORY", f"{DEFAULT_PREFIX}-inventory")
        self.table_tasks = source.get("TABLE_TASKS", f"{DEFAULT_PREFIX}-tasks")
        self.table_deliveries = source.get("TABLE_DELIVERIES", f"{DEFAULT_PREFIX}-deliveries")
        self.table_volunteers = source.get("TABLE_VOLUNTEERS", f"{DEFAULT_PREFIX}-volunteers")
        self.table_allocations = source.get(
            "TABLE_ALLOCATIONS", f"{DEFAULT_PREFIX}-allocations"
        )
        self.table_notifications = source.get(
            "TABLE_NOTIFICATIONS", f"{DEFAULT_PREFIX}-notifications"
        )
        self.table_activity = source.get(
            "TABLE_ACTIVITY", f"{DEFAULT_PREFIX}-activity"
        )
        self.table_notification_preferences = source.get(
            "TABLE_NOTIFICATION_PREFERENCES", f"{DEFAULT_PREFIX}-notification-preferences"
        )

        # Donation image storage. The bucket stays private; the API hands out
        # short-lived presigned URLs only.
        self.images_bucket = source.get("IMAGES_BUCKET", "")
        # Local-first storage. When IMAGES_BUCKET is empty, uploads use the
        # local file adapter instead of S3.
        self.storage_backend = source.get("STORAGE_BACKEND", "").strip().lower()
        self.local_storage_dir = source.get("LOCAL_STORAGE_DIR", ".local/storage")
        self.local_storage_base_url = source.get(
            "LOCAL_STORAGE_BASE_URL", "http://127.0.0.1:8080/v1"
        )
        self.upload_expiry_seconds = _int_env(
            source, "UPLOAD_EXPIRY_SECONDS", DEFAULT_UPLOAD_EXPIRY_SECONDS
        )
        self.max_upload_bytes = _int_env(
            source, "MAX_UPLOAD_BYTES", DEFAULT_MAX_UPLOAD_BYTES
        )

    @property
    def dev_auth_enabled(self) -> bool:
        """Header-based identity is allowed only in a local environment."""

        return self.environment == "local" and self.allow_dev_auth


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


def reset_settings_cache() -> None:
    """Test helper: re-read environment variables."""

    get_settings.cache_clear()
