# Copyright (c) 2026 Milkeyyy

"""フィードバック閲覧・修正 API (MoguTune-API へのプロキシ)"""

from __future__ import annotations

from http import HTTPStatus
from typing import Annotated, Any, Literal
from urllib.parse import quote

import httpx2 as httpx
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from mogutune_dashboard.access import CurrentUser
from mogutune_dashboard.config import get_settings
from mogutune_dashboard.deps import HttpDep
from mogutune_dashboard.routers.paths import check_path_param
from mogutune_dashboard.utils import id_str

router = APIRouter(prefix="/api/feedback", tags=["feedback"])
overrides_router = APIRouter(prefix="/api/overrides", tags=["overrides"])

FeedbackType = Literal["title", "chorus", "other"]
FeedbackStatus = Literal["open", "resolved"]
BACKEND_TIMEOUT_SECONDS = 10.0


class TitleFixRequest(BaseModel):
	"""楽曲名修正リクエスト"""

	title: str = Field(min_length=1, max_length=500)
	artist: str | None = Field(default=None, max_length=500)


class ChorusFixRequest(BaseModel):
	"""サビ位置修正リクエスト"""

	start_time: float = Field(ge=0)
	end_time: float | None = Field(default=None, ge=0)


async def _backend_request(
	http: httpx.AsyncClient,
	method: str,
	path: str,
	*,
	params: dict[str, Any] | None = None,
	payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
	"""MoguTune-API へ Secret 付きリクエストを送り data を返す"""
	settings = get_settings()
	if not settings.backend_api_url or not settings.backend_api_secret:
		raise HTTPException(
			status_code=HTTPStatus.SERVICE_UNAVAILABLE,
			detail="BACKEND_API_URL / BACKEND_API_SECRET が設定されていません",
		)

	url = f"{settings.backend_api_url}{path}"
	try:
		response = await http.request(
			method,
			url,
			params=params,
			json=payload,
			headers={"Secret": settings.backend_api_secret},
			timeout=BACKEND_TIMEOUT_SECONDS,
		)
	except httpx.HTTPError as e:
		raise HTTPException(status_code=HTTPStatus.BAD_GATEWAY, detail="バックエンドへの接続に失敗しました") from e

	if response.status_code >= HTTPStatus.BAD_REQUEST:
		detail: str | None = None
		try:
			body = response.json()
			if isinstance(body, dict) and isinstance(body.get("detail"), str):
				detail = body["detail"]
		except ValueError:
			detail = None
		pass_through = {
			HTTPStatus.BAD_REQUEST,
			HTTPStatus.NOT_FOUND,
			HTTPStatus.CONFLICT,
			HTTPStatus.UNPROCESSABLE_ENTITY,
		}
		status_code = response.status_code if response.status_code in pass_through else HTTPStatus.BAD_GATEWAY
		raise HTTPException(status_code=status_code, detail=detail or "バックエンドでエラーが発生しました")

	try:
		body = response.json()
	except ValueError as e:
		raise HTTPException(status_code=HTTPStatus.BAD_GATEWAY, detail="バックエンドの応答が不正です") from e
	if not isinstance(body, dict) or not isinstance(body.get("data"), dict):
		raise HTTPException(status_code=HTTPStatus.BAD_GATEWAY, detail="バックエンドの応答が不正です")
	return body["data"]


@router.get("")
async def list_feedback(
	http: HttpDep,
	limit: Annotated[int, Query(ge=1, le=200)] = 50,
	offset: Annotated[int, Query(ge=0)] = 0,
	feedback_type: Annotated[FeedbackType | None, Query(alias="type")] = None,
	feedback_status: Annotated[FeedbackStatus | None, Query(alias="status")] = None,
) -> dict[str, Any]:
	"""フィードバック一覧を返す"""
	params: dict[str, Any] = {"limit": limit, "offset": offset}
	if feedback_type is not None:
		params["type"] = feedback_type
	if feedback_status is not None:
		params["status"] = feedback_status
	data = await _backend_request(http, "GET", "/feedback", params=params)
	items = data.get("items")
	if isinstance(items, list):
		data = {**data, "items": [_feedback_item(item) if isinstance(item, dict) else item for item in items]}
	return data


def _feedback_item(item: dict[str, Any]) -> dict[str, Any]:
	"""フィードバック項目の Discord ID を文字列化する"""
	result = dict(item)
	for key in ("user_id", "guild_id", "channel_id"):
		if key in result:
			result[key] = id_str(result[key])
	return result


@router.put("/{feedback_id}/title")
async def fix_feedback_title(
	feedback_id: str,
	payload: TitleFixRequest,
	http: HttpDep,
	user: CurrentUser,
) -> dict[str, Any]:
	"""フィードバックの動画へ楽曲名の手動上書きを保存する"""
	check_path_param(feedback_id, "feedback_id")
	return await _backend_request(
		http,
		"PUT",
		f"/feedback/{quote(feedback_id, safe='')}/title",
		payload={"title": payload.title, "artist": payload.artist, "updated_by": user.display_name},
	)


@router.put("/{feedback_id}/chorus")
async def fix_feedback_chorus(
	feedback_id: str,
	payload: ChorusFixRequest,
	http: HttpDep,
	user: CurrentUser,
) -> dict[str, Any]:
	"""フィードバックの動画へサビ位置の手動上書きを保存する"""
	check_path_param(feedback_id, "feedback_id")
	return await _backend_request(
		http,
		"PUT",
		f"/feedback/{quote(feedback_id, safe='')}/chorus",
		payload={"start_time": payload.start_time, "end_time": payload.end_time, "updated_by": user.display_name},
	)


@router.delete("/{feedback_id}")
async def delete_feedback(feedback_id: str, http: HttpDep) -> dict[str, Any]:
	"""フィードバックを削除する (上書きがある場合はバックエンドが 409 を返す)"""
	check_path_param(feedback_id, "feedback_id")
	return await _backend_request(http, "DELETE", f"/feedback/{quote(feedback_id, safe='')}")


@overrides_router.delete("/titles/{video_id}")
async def delete_title_override(video_id: str, http: HttpDep) -> dict[str, Any]:
	"""楽曲名の手動上書きを解除する"""
	check_path_param(video_id, "video_id")
	return await _backend_request(http, "DELETE", f"/overrides/titles/{quote(video_id, safe='')}")


@overrides_router.delete("/chorus/{video_id}")
async def delete_chorus_override(video_id: str, http: HttpDep) -> dict[str, Any]:
	"""サビ位置の手動上書きを解除する"""
	check_path_param(video_id, "video_id")
	return await _backend_request(http, "DELETE", f"/overrides/chorus/{quote(video_id, safe='')}")
