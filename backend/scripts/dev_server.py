#!/usr/bin/env python3.12
"""Local HTTP server for the Blanket Run API.

It turns a normal HTTP request into an API Gateway proxy event and calls the
same handler Lambda uses, so local behaviour matches the deployed API.

Dev auth is header based (ENVIRONMENT=local and ALLOW_DEV_AUTH=true):

    curl -H "x-dev-user-role: admin" -H "x-dev-user-id: admin-1" \\
         http://127.0.0.1:8080/v1/dashboard/summary

Run it with:  ./scripts/dev_server.py --port 8080
"""

from __future__ import annotations

import argparse
import itertools
import json
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

SRC = Path(__file__).resolve().parents[1] / "src"
sys.path.insert(0, str(SRC))

from common.config import get_settings  # noqa: E402
from common.responses import cors_headers  # noqa: E402
from handlers import (  # noqa: E402
    allocations,
    analytics,
    dashboard,
    notifications,
    deliveries,
    donations,
    inventory,
    requests,
    shelters,
    tasks,
    volunteers,
)

ROUTES = {
    "/allocations": allocations,
    "/analytics": analytics,
    "/notifications": notifications,
    "/activity": notifications,
    "/donations": donations,
    "/collection-centers": donations,
    "/shelters": shelters,
    "/requests": requests,
    "/inventory": inventory,
    "/tasks": tasks,
    "/deliveries": deliveries,
    "/volunteers": volunteers,
    "/dashboard": dashboard,
}

_counter = itertools.count(1)


class DevHandler(BaseHTTPRequestHandler):
    server_version = "BlanketRunDev/0.1"
    protocol_version = "HTTP/1.1"

    def _dispatch(self) -> None:
        if self.command == "OPTIONS":
            self.send_response(204)
            for key, value in cors_headers().items():
                self.send_header(key, value)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        parsed = urlparse(self.path)
        path = parsed.path
        if path.startswith("/v1"):
            path = path[len("/v1") :] or "/"

        if path.startswith("/files/"):
            self._handle_file(path, parsed)
            return

        module = ROUTES.get("/" + path.lstrip("/").split("/")[0])
        if module is None:
            self._write(404, {"error": {"code": "NOT_FOUND", "message": "No route."}})
            return

        length = int(self.headers.get("Content-Length") or 0)
        raw_body = self.rfile.read(length).decode("utf-8") if length else None
        query = {key: values[0] for key, values in parse_qs(parsed.query).items()}

        event: dict[str, Any] = {
            "httpMethod": self.command,
            "path": path,
            "headers": {key.lower(): value for key, value in self.headers.items()},
            "queryStringParameters": query or None,
            "body": raw_body,
            "requestContext": {
                "requestId": f"local-{next(_counter)}",
                "stage": "local",
            },
        }

        result = module.lambda_handler(event, None)
        self._write(result["statusCode"], json.loads(result["body"]))

    def _write(self, status: int, payload: dict[str, Any]) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        for key, value in cors_headers().items():
            self.send_header(key, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_file(self, path: str, parsed) -> None:
        from pathlib import Path
        from common.config import get_settings

        settings = get_settings()
        root = Path(settings.local_storage_dir)
        key = path[len("/files/") :]
        # Keep the key inside the storage root.
        target = (root / key).resolve()
        if root.resolve() not in target.parents and target != root.resolve():
            self._write(403, {"error": {"code": "FORBIDDEN", "message": "Invalid file path."}})
            return

        if self.command == "HEAD":
            if target.is_file():
                body = b""
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", str(target.stat().st_size))
                self.end_headers()
            else:
                self.send_response(404)
                self.end_headers()
            return

        if self.command == "PUT":
            length = int(self.headers.get("Content-Length") or 0)
            data = self.rfile.read(length)
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
            self.send_response(200)
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if self.command == "GET":
            if not target.is_file():
                self._write(404, {"error": {"code": "NOT_FOUND", "message": "File not found."}})
                return
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", self.headers.get("Content-Type") or "application/octet-stream")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
            return

        self._write(405, {"error": {"code": "METHOD_NOT_ALLOWED", "message": "Method not allowed."}})

    do_GET = _dispatch
    do_POST = _dispatch
    do_PATCH = _dispatch
    do_PUT = _dispatch
    do_OPTIONS = _dispatch

    def log_message(self, format: str, *args: Any) -> None:
        sys.stderr.write(f"{self.address_string()} {format % args}\n")


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Blanket Run API locally.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    settings = get_settings()
    if not settings.dev_auth_enabled:
        print(
            "Dev auth is off. Set ENVIRONMENT=local and ALLOW_DEV_AUTH=true "
            "to use the x-dev-user-* headers.",
            file=sys.stderr,
        )

    server = ThreadingHTTPServer((args.host, args.port), DevHandler)
    print(f"Blanket Run API on http://{args.host}:{args.port}/v1")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
