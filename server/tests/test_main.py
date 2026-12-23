# Copyright (c) 2026 Milkeyyy

"""ミドルウェア (セキュリティヘッダー・CSRF) のテスト"""

from __future__ import annotations

import os
from typing import TYPE_CHECKING

import httpx2 as httpx

from mogutune_dashboard.config import Settings

if TYPE_CHECKING:
	import pytest

# main の import 時に設定を読み込むため、必須項目を仮の値で埋めて import 後に戻す
_ENV_KEYS = ("DB_URI", "CF_ACCESS_TEAM_DOMAIN", "CF_ACCESS_AUD", "DASHBOARD_STATIC_DIR")
_SAVED_ENV = {key: os.environ.get(key) for key in _ENV_KEYS}
os.environ.setdefault("DB_URI", "mongodb://localhost:27017")
os.environ.setdefault("CF_ACCESS_TEAM_DOMAIN", "https://team.cloudflareaccess.com")
os.environ.setdefault("CF_ACCESS_AUD", "aud")
os.environ.setdefault("DASHBOARD_STATIC_DIR", ".")
from mogutune_dashboard import main  # noqa: E402

for _key, _value in _SAVED_ENV.items():
	if _value is None:
		os.environ.pop(_key, None)
	else:
		os.environ[_key] = _value


def _settings(*, auth_disabled: bool, allowed_origins: frozenset[str] = frozenset()) -> Settings:
	return Settings(
		db_uri="mongodb://localhost:27017",
		db_name="mogutune",
		cf_access_team_domain="https://team.cloudflareaccess.com",
		cf_access_aud="aud",
		allowed_emails=frozenset(),
		auth_disabled=auth_disabled,
		timezone="UTC",
		static_dir=".",
		allowed_origins=allowed_origins,
	)


def _client() -> httpx.AsyncClient:
	return httpx.AsyncClient(transport=httpx.ASGITransport(app=main.app), base_url="https://dash.example.com")


async def test_security_headers_on_all_responses(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(main, "get_settings", lambda: _settings(auth_disabled=False))
	async with _client() as client:
		health = await client.get("/healthz")
		unauthorized = await client.get("/api/me")
	for response in (health, unauthorized):
		assert response.headers["content-security-policy"] == "frame-ancestors 'none'"
		assert response.headers["x-frame-options"] == "DENY"
	assert unauthorized.status_code == 401


async def test_csrf_rejects_missing_origin(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(
		main, "get_settings", lambda: _settings(auth_disabled=True, allowed_origins=frozenset({"https://dash.example.com"}))
	)
	async with _client() as client:
		missing = await client.post("/api/me")
		wrong = await client.post("/api/me", headers={"origin": "https://evil.example"})
		allowed = await client.post("/api/me", headers={"origin": "https://dash.example.com"})
	assert missing.status_code == 403
	assert wrong.status_code == 403
	assert allowed.status_code != 403
