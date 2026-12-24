# Copyright (c) 2026 Milkeyyy

"""サビ解析の一覧・詳細・手動解析 API (MoguTune-API へのプロキシ)"""

from __future__ import annotations

from typing import Annotated
from urllib.parse import quote, urlparse

import httpx2 as httpx
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, field_validator

from mogutune_dashboard.config import get_settings
from mogutune_dashboard.routers.paths import check_path_param

router = APIRouter(prefix="/api/analysis", tags=["analysis"])

REQUEST_TIMEOUT_SECONDS = 60.0


ALLOWED_URL_HOSTS = frozenset(
	{
		"youtube.com",
		"www.youtube.com",
		"m.youtube.com",
		"music.youtube.com",
		"youtu.be",
		"open.spotify.com",
		"soundcloud.com",
		"www.soundcloud.com",
		"m.soundcloud.com",
	}
)


class AnalysisQueueBody(BaseModel):
	"""手動解析リクエスト"""

	url: str
	force: bool = False

	@field_validator("url")
	@classmethod
	def _validate_url(cls, value: str) -> str:
		"""解析対象を既知の音楽サービス URL に限定する"""
		parsed = urlparse(value)
		if (
			parsed.scheme != "https"
			or parsed.hostname is None
			or parsed.hostname.lower() not in ALLOWED_URL_HOSTS
			or parsed.username is not None
			or parsed.password is not None
			or parsed.port is not None
		):
			message = "解析できない URL です"
			raise ValueError(message)
		return value


def _backend() -> tuple[str, str]:
	"""バックエンド API の URL とシークレットを返す"""
	settings = get_settings()
	return settings.backend_api_url.rstrip("/"), settings.backend_api_secret


async def _request(request: Request, method: str, path: str, **kwargs: object) -> object:
	"""MoguTune-API へリクエストして data 部分を取り出す"""
	base_url, secret = _backend()
	if not base_url or not secret:
		raise HTTPException(status_code=503, detail="解析APIが設定されていません")

	try:
		response = await request.app.state.http.request(
			method,
			base_url + path,
			headers={"Secret": secret},
			timeout=REQUEST_TIMEOUT_SECONDS,
			**kwargs,
		)
	except httpx.HTTPError as e:
		raise HTTPException(status_code=502, detail=f"解析APIへの接続に失敗しました: {e}") from e

	if response.is_error:
		detail = "解析APIがエラーを返しました"
		try:
			payload = response.json()
		except ValueError:
			payload = None
		if isinstance(payload, dict) and isinstance(payload.get("detail"), str):
			detail = payload["detail"]
		raise HTTPException(status_code=502, detail=detail)

	try:
		payload = response.json()
	except ValueError as e:
		raise HTTPException(status_code=502, detail="解析APIの応答を解釈できませんでした") from e
	if isinstance(payload, dict) and "data" in payload:
		return payload["data"]
	return payload


@router.get("/list")
async def analysis_list(
	request: Request,
	q: str = "",
	limit: Annotated[int, Query(ge=1, le=200)] = 50,
	offset: Annotated[int, Query(ge=0)] = 0,
) -> object:
	"""解析済み楽曲の一覧を返す"""
	return await _request(request, "GET", "/analysis/list", params={"q": q, "limit": limit, "offset": offset})


@router.get("/queue")
async def analysis_queue_status(request: Request) -> object:
	"""解析キューの現在の状態を返す"""
	return await _request(request, "GET", "/analysis/queue")


@router.get("/{video_id}")
async def analysis_detail(request: Request, video_id: str) -> object:
	"""1曲の解析詳細を返す"""
	check_path_param(video_id, "video_id")
	return await _request(request, "GET", f"/analysis/{quote(video_id, safe='')}")


@router.post("/queue")
async def analysis_queue(request: Request, body: AnalysisQueueBody) -> object:
	"""手動解析をキューへ投入する"""
	return await _request(request, "POST", "/analysis/queue", json=body.model_dump())
