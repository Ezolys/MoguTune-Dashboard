# Copyright (c) 2026 Milkeyyy

# ruff: noqa: ANN401

"""フィードバック API プロキシのテスト"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi import HTTPException

from mogutune_dashboard.access import AccessUser
from mogutune_dashboard.config import Settings
from mogutune_dashboard.routers import feedback


class FakeResponse:
	"""httpx2.Response の最小スタブ"""

	def __init__(self, status_code: int = 200, payload: Any = None) -> None:
		self.status_code = status_code
		self.payload = payload

	def json(self) -> Any:
		return self.payload


class FakeHttp:
	"""httpx2.AsyncClient の最小スタブ"""

	def __init__(self, response: FakeResponse) -> None:
		self.response = response
		self.calls: list[tuple[str, str, dict[str, Any]]] = []

	async def request(self, method: str, url: str, **kwargs: Any) -> FakeResponse:
		self.calls.append((method, url, kwargs))
		return self.response


def _settings(
	*,
	backend_api_url: str = "http://backend:2334",
	backend_api_secret: str = "secret",  # noqa: S107
) -> Settings:
	return Settings(
		db_uri="mongodb://localhost:27017",
		db_name="mogutune",
		cf_access_team_domain="",
		cf_access_aud="",
		allowed_emails=frozenset(),
		auth_disabled=True,
		timezone="UTC",
		static_dir=".",
		allowed_origins=frozenset(),
		backend_api_url=backend_api_url,
		backend_api_secret=backend_api_secret,
	)


def _get_settings() -> Settings:
	return _settings()


async def test_list_feedback_proxies_query_and_secret(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", _get_settings)
	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"items": [], "total": 0}}))

	result = await feedback.list_feedback(http=http, limit=25, offset=5, feedback_type="title", feedback_status="open")

	assert result == {"items": [], "total": 0}
	method, url, kwargs = http.calls[0]
	assert method == "GET"
	assert url == "http://backend:2334/feedback"
	assert kwargs["params"] == {"limit": 25, "offset": 5, "type": "title", "status": "open"}
	assert kwargs["headers"] == {"Secret": "secret"}


async def test_list_feedback_stringifies_ids(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", _get_settings)
	payload = {
		"detail": "OK",
		"data": {
			"items": [
				{
					"id": "feedback-id",
					"user_id": 1234567890123456789,
					"guild_id": 1234567890123456790,
					"channel_id": 1234567890123456791,
				}
			],
			"total": 1,
		},
	}
	http = FakeHttp(FakeResponse(payload=payload))

	result = await feedback.list_feedback(http=http, limit=25, offset=0, feedback_type=None, feedback_status=None)

	item = result["items"][0]
	assert item["user_id"] == "1234567890123456789"
	assert item["guild_id"] == "1234567890123456790"
	assert item["channel_id"] == "1234567890123456791"


async def test_fix_title_passes_updated_by(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", _get_settings)
	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"video_id": "vid", "status": "resolved"}}))
	user = AccessUser(email="editor@example.com", sub=None)

	result = await feedback.fix_feedback_title(
		"feedback-id",
		feedback.TitleFixRequest(title="Correct Title", artist="Artist"),
		http=http,
		user=user,
	)

	assert result["status"] == "resolved"
	method, url, kwargs = http.calls[0]
	assert method == "PUT"
	assert url == "http://backend:2334/feedback/feedback-id/title"
	assert kwargs["json"] == {"title": "Correct Title", "artist": "Artist", "updated_by": "editor@example.com"}


async def test_delete_chorus_override_and_backend_error(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", _get_settings)
	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"deleted": 1}}))
	result = await feedback.delete_chorus_override("vid", http=http)
	assert result == {"deleted": 1}
	assert http.calls[0][:2] == ("DELETE", "http://backend:2334/overrides/chorus/vid")

	error_http = FakeHttp(FakeResponse(status_code=404, payload={"detail": "Feedback not found"}))
	with pytest.raises(HTTPException) as exc_info:
		await feedback.delete_title_override("missing", http=error_http)
	assert exc_info.value.status_code == 404
	assert exc_info.value.detail == "Feedback not found"


async def test_delete_feedback_proxies_and_passes_conflict(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", _get_settings)
	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"deleted": 1}}))
	result = await feedback.delete_feedback("feedback-id", http=http)
	assert result == {"deleted": 1}
	assert http.calls[0][:2] == ("DELETE", "http://backend:2334/feedback/feedback-id")

	conflict_http = FakeHttp(FakeResponse(status_code=409, payload={"detail": "Feedback has overrides"}))
	with pytest.raises(HTTPException) as exc_info:
		await feedback.delete_feedback("with-overrides", http=conflict_http)
	assert exc_info.value.status_code == 409
	assert exc_info.value.detail == "Feedback has overrides"


async def test_path_params_are_percent_encoded(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", _get_settings)
	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"deleted": 1}}))
	await feedback.delete_feedback("abc?x=1#frag", http=http)
	assert http.calls[0][:2] == ("DELETE", "http://backend:2334/feedback/abc%3Fx%3D1%23frag")

	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"deleted": 1}}))
	await feedback.delete_title_override("vid?x=1#frag", http=http)
	assert http.calls[0][:2] == ("DELETE", "http://backend:2334/overrides/titles/vid%3Fx%3D1%23frag")


async def test_missing_backend_url_returns_503(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(feedback, "get_settings", lambda: _settings(backend_api_url=""))
	http = FakeHttp(FakeResponse(payload={"detail": "OK", "data": {"items": [], "total": 0}}))

	with pytest.raises(HTTPException) as exc_info:
		await feedback.list_feedback(http=http, limit=50, offset=0, feedback_type=None, feedback_status=None)
	assert exc_info.value.status_code == 503
