# Copyright (c) 2026 Milkeyyy

# ruff: noqa: ANN401

"""解析 API プロキシのテスト"""

from __future__ import annotations

from typing import Any

import pytest
from fastapi import HTTPException
from pydantic import ValidationError

from mogutune_dashboard.config import Settings
from mogutune_dashboard.routers import analysis
from mogutune_dashboard.routers.paths import check_path_param


class FakeResponse:
	"""httpx2.Response の最小スタブ"""

	def __init__(self, payload: Any = None) -> None:
		self.payload = payload
		self.is_error = False

	def json(self) -> Any:
		return self.payload


class FakeHttp:
	"""httpx2.AsyncClient の最小スタブ"""

	def __init__(self) -> None:
		self.calls: list[tuple[str, str, dict[str, Any]]] = []

	async def request(self, method: str, url: str, **kwargs: Any) -> FakeResponse:
		self.calls.append((method, url, kwargs))
		return FakeResponse(payload={"data": {"video_id": "vid"}})


class FakeState:
	"""request.app.state の最小スタブ"""

	def __init__(self, http: FakeHttp) -> None:
		self.http = http


class FakeApp:
	"""request.app の最小スタブ"""

	def __init__(self, http: FakeHttp) -> None:
		self.state = FakeState(http)


class FakeRequest:
	"""Request の最小スタブ"""

	def __init__(self, http: FakeHttp) -> None:
		self.app = FakeApp(http)


def _settings() -> Settings:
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
		backend_api_url="http://backend:2334",
		backend_api_secret="secret",  # noqa: S106
	)


@pytest.mark.parametrize(
	"url",
	[
		"https://www.youtube.com/watch?v=dQw4w9WgXcQ",
		"https://music.youtube.com/playlist?list=PL123",
		"https://open.spotify.com/track/abc123",
		"https://soundcloud.com/artist/track",
	],
)
def test_queue_accepts_known_hosts(url: str) -> None:
	assert analysis.AnalysisQueueBody(url=url).url == url


@pytest.mark.parametrize(
	"url",
	[
		"https://soundcloud.com.evil.example/x",
		"https://evil.example/?soundcloud.com/a",
		"http://soundcloud.com/a",
		"https://user@soundcloud.com/a",
		"https://soundcloud.com:8443/a",
		"file:///etc/passwd",
		"not a url",
	],
)
def test_queue_rejects_untrusted_urls(url: str) -> None:
	with pytest.raises(ValidationError):
		analysis.AnalysisQueueBody(url=url)


async def test_detail_encodes_video_id(monkeypatch: pytest.MonkeyPatch) -> None:
	monkeypatch.setattr(analysis, "get_settings", _settings)
	http = FakeHttp()
	result = await analysis.analysis_detail(FakeRequest(http), "vid?x=1#frag")  # type: ignore[arg-type]
	assert result == {"video_id": "vid"}
	assert http.calls[0][:2] == ("GET", "http://backend:2334/analysis/vid%3Fx%3D1%23frag")


@pytest.mark.parametrize("value", ["", ".", ".."])
def test_path_param_rejects_dot_segments(value: str) -> None:
	with pytest.raises(HTTPException) as exc_info:
		check_path_param(value, "video_id")
	assert exc_info.value.status_code == 400


def test_path_param_allows_normal_id() -> None:
	assert check_path_param("dQw4w9WgXcQ", "video_id") == "dQw4w9WgXcQ"


def test_queue_rejects_overlong_url() -> None:
	path = "a" * 2048
	with pytest.raises(ValidationError):
		analysis.AnalysisQueueBody(url=f"https://www.youtube.com/watch?v={path}")


def test_queue_rate_limit() -> None:
	analysis._queue_attempts.clear()
	for _ in range(analysis.QUEUE_RATE_LIMIT):
		analysis.check_queue_rate_limit("user-1")
	with pytest.raises(HTTPException) as exc_info:
		analysis.check_queue_rate_limit("user-1")
	assert exc_info.value.status_code == 429
	# 別ユーザーには影響しない
	analysis.check_queue_rate_limit("user-2")
