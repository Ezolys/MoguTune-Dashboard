# Copyright (c) 2026 Milkeyyy

"""クイズ統計 API (サーバー別・プレイリスト・アーティスト・楽曲・ユーザー)"""

from __future__ import annotations

from typing import Annotated, Literal

from fastapi import APIRouter, Query

from mogutune_dashboard.deps import DbDep
from mogutune_dashboard.utils import accuracy_percent, days_ago, id_str, to_jsonable

router = APIRouter(prefix="/api/quiz", tags=["quiz-stats"])

STATS_LIMIT = 200
DEFAULT_LIMIT = 50
GUILD_STATS_LIMIT = 1000
USER_ARTIST_LIMIT = 50


def _match(days: int | None, guild_id: int | None, *, field: str) -> dict:
	"""集計用の $match 条件を生成する"""
	match: dict = {}
	if days is not None:
		match[field] = {"$gte": days_ago(days)}
	if guild_id is not None:
		match["guild_id"] = guild_id
	return match


def _first_count(rows: list[dict] | None) -> int:
	"""$count 集計の先頭値を返す"""
	if not rows:
		return 0
	value = rows[0].get("count", 0)
	return int(value) if isinstance(value, (int, float)) else 0


def _int_field(row: dict, key: str) -> int:
	"""集計結果の数値フィールドを整数で返す (欠損・非数値は 0)"""
	value = row.get(key, 0)
	return int(value) if isinstance(value, (int, float)) else 0


def _question_metrics() -> dict:
	"""出題ログの集計用アキュムレータを返す"""
	return {
		"asked": {"$sum": 1},
		"resolved": {"$sum": {"$cond": [{"$in": ["$outcome", ["correct", "skipped", "timed_out"]]}, 1, 0]}},
		"correct": {"$sum": {"$cond": [{"$eq": ["$outcome", "correct"]}, 1, 0]}},
		"wrong": {"$sum": {"$size": {"$ifNull": ["$wrong_attempts", []]}}},
		"skipped": {"$sum": {"$cond": [{"$eq": ["$outcome", "skipped"]}, 1, 0]}},
		"timed_out": {"$sum": {"$cond": [{"$eq": ["$outcome", "timed_out"]}, 1, 0]}},
		"playback_error": {"$sum": {"$cond": [{"$eq": ["$outcome", "playback_error"]}, 1, 0]}},
		"unfinished": {"$sum": {"$cond": [{"$eq": ["$outcome", "unfinished"]}, 1, 0]}},
	}


def _accuracy_ratio_stage(total_field: str) -> dict:
	"""正答率の並び替え用比率を計算する $addFields ステージを返す"""
	return {"$addFields": {"accuracy_ratio": {"$cond": [{"$gt": [f"${total_field}", 0]}, {"$divide": ["$correct", f"${total_field}"]}, 0]}}}


def _question_sort(sort: str) -> dict:
	"""出題数 / 正答率の並び替え条件を返す"""
	if sort == "accuracy":
		return {"accuracy_ratio": -1, "asked": -1, "_id": 1}
	return {"asked": -1, "correct": -1, "_id": 1}


def _question_stat_item(row: dict) -> dict:
	"""出題ログの集計結果から共通の統計項目を生成する"""
	correct = _int_field(row, "correct")
	resolved = _int_field(row, "resolved")
	return {
		"asked": _int_field(row, "asked"),
		"resolved": resolved,
		"correct": correct,
		"wrong": _int_field(row, "wrong"),
		"skipped": _int_field(row, "skipped"),
		"timed_out": _int_field(row, "timed_out"),
		"playback_error": _int_field(row, "playback_error"),
		"unfinished": _int_field(row, "unfinished"),
		"accuracy": accuracy_percent(correct, resolved),
	}


def _user_sort(sort: str) -> dict:
	"""ユーザー統計の並び替え条件を返す"""
	if sort == "accuracy":
		return {"accuracy_ratio": -1, "correct": -1, "_id": 1}
	if sort == "participated":
		return {"participated": -1, "correct": -1, "_id": 1}
	return {"correct": -1, "participated": -1, "_id": 1}


@router.get("/guilds")
async def quiz_guilds(
	db: DbDep,
	days: Annotated[int | None, Query(ge=1, le=365)] = None,
	guild_id: Annotated[int | None, Query()] = None,
) -> dict:
	"""サーバーごとのクイズ実施数を返す (期間未指定は全期間)"""
	pipeline = [
		{"$match": _match(days, guild_id, field="ended_at")},
		{"$sort": {"ended_at": 1}},
		{
			"$group": {
				"_id": "$guild_id",
				"guild_name": {"$last": "$guild_name"},
				"quizzes": {"$sum": 1},
				"completed": {"$sum": {"$cond": [{"$gte": ["$completed_questions", "$question_total"]}, 1, 0]}},
				"questions": {"$sum": {"$ifNull": ["$completed_questions", 0]}},
				"participants": {"$sum": {"$size": {"$ifNull": ["$participants", []]}}},
				"last_ended_at": {"$max": "$ended_at"},
			}
		},
		{"$sort": {"quizzes": -1, "_id": 1}},
		{"$limit": GUILD_STATS_LIMIT},
	]
	cursor = await db["quiz_history"].aggregate(pipeline)
	rows = await cursor.to_list(length=GUILD_STATS_LIMIT)
	items = [
		{
			"guild_id": id_str(row.get("_id")),
			"guild_name": row.get("guild_name"),
			"quizzes": _int_field(row, "quizzes"),
			"completed": _int_field(row, "completed"),
			"questions": _int_field(row, "questions"),
			"participants": _int_field(row, "participants"),
			"last_ended_at": to_jsonable(row.get("last_ended_at")),
		}
		for row in rows
	]
	return {"items": items, "total": len(items)}


@router.get("/playlists")
async def quiz_playlists(
	db: DbDep,
	days: Annotated[int | None, Query(ge=1, le=365)] = None,
	guild_id: Annotated[int | None, Query()] = None,
	limit: Annotated[int, Query(ge=1, le=STATS_LIMIT)] = DEFAULT_LIMIT,
	offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
	"""プレイリスト・アルバムごとの使用実績を返す"""
	match = _match(days, guild_id, field="ended_at")
	match["playlist.key"] = {"$exists": True, "$type": "string", "$ne": ""}
	pipeline = [
		{"$match": match},
		{"$sort": {"ended_at": 1}},
		{
			"$group": {
				"_id": "$playlist.key",
				"name": {"$last": "$playlist.name"},
				"kind": {"$last": "$playlist.kind"},
				"source": {"$last": "$playlist.source"},
				"track_total": {"$last": "$playlist.track_total"},
				"quizzes": {"$sum": 1},
				"completed": {"$sum": {"$cond": [{"$gte": ["$completed_questions", "$question_total"]}, 1, 0]}},
				"questions": {"$sum": {"$ifNull": ["$completed_questions", 0]}},
				"participants": {"$sum": {"$size": {"$ifNull": ["$participants", []]}}},
				"last_used_at": {"$max": "$ended_at"},
			}
		},
		{"$sort": {"quizzes": -1, "last_used_at": -1, "_id": 1}},
		{
			"$facet": {
				"items": [{"$skip": offset}, {"$limit": limit}],
				"total": [{"$count": "count"}],
			}
		},
	]
	cursor = await db["quiz_history"].aggregate(pipeline)
	rows = await cursor.to_list(length=1)
	facet = rows[0] if rows else {}
	items = [
		{
			"key": row.get("_id"),
			"name": row.get("name") or "",
			"kind": row.get("kind") or "playlist",
			"source": row.get("source"),
			"track_total": _int_field(row, "track_total"),
			"quizzes": _int_field(row, "quizzes"),
			"completed": _int_field(row, "completed"),
			"questions": _int_field(row, "questions"),
			"participants": _int_field(row, "participants"),
			"last_used_at": to_jsonable(row.get("last_used_at")),
		}
		for row in facet.get("items", [])
	]
	return {"items": items, "total": _first_count(facet.get("total"))}


@router.get("/artists")
async def quiz_artists(
	db: DbDep,
	days: Annotated[int | None, Query(ge=1, le=365)] = None,
	guild_id: Annotated[int | None, Query()] = None,
	sort: Annotated[Literal["asked", "accuracy"], Query()] = "asked",
	limit: Annotated[int, Query(ge=1, le=STATS_LIMIT)] = DEFAULT_LIMIT,
	offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
	"""アーティストごとの出題数・正答率を返す"""
	match = _match(days, guild_id, field="started_at")
	match["track.author"] = {"$exists": True, "$type": "string", "$ne": ""}
	pipeline: list[dict] = [
		{"$match": match},
		{"$group": {"_id": "$track.author", **_question_metrics()}},
	]
	if sort == "accuracy":
		pipeline.append(_accuracy_ratio_stage("resolved"))
	pipeline += [
		{"$sort": _question_sort(sort)},
		{
			"$facet": {
				"items": [{"$skip": offset}, {"$limit": limit}],
				"total": [{"$count": "count"}],
			}
		},
	]
	cursor = await db["quiz_questions"].aggregate(pipeline)
	rows = await cursor.to_list(length=1)
	facet = rows[0] if rows else {}
	items = [{"author": row.get("_id") or "", **_question_stat_item(row)} for row in facet.get("items", [])]
	return {"items": items, "total": _first_count(facet.get("total"))}


@router.get("/tracks")
async def quiz_tracks(
	db: DbDep,
	days: Annotated[int | None, Query(ge=1, le=365)] = None,
	guild_id: Annotated[int | None, Query()] = None,
	sort: Annotated[Literal["asked", "accuracy"], Query()] = "asked",
	limit: Annotated[int, Query(ge=1, le=STATS_LIMIT)] = DEFAULT_LIMIT,
	offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
	"""楽曲ごとの出題数・正答率を返す"""
	match = _match(days, guild_id, field="started_at")
	match["track.key"] = {"$exists": True, "$type": "string", "$ne": ""}
	pipeline: list[dict] = [
		{"$match": match},
		{"$sort": {"started_at": 1}},
		{
			"$group": {
				"_id": "$track.key",
				"title": {"$last": "$track.title"},
				"author": {"$last": "$track.author"},
				"source": {"$last": "$track.source"},
				"uri": {"$last": "$track.uri"},
				"isrc": {"$last": "$track.isrc"},
				**_question_metrics(),
			}
		},
	]
	if sort == "accuracy":
		pipeline.append(_accuracy_ratio_stage("resolved"))
	pipeline += [
		{"$sort": _question_sort(sort)},
		{
			"$facet": {
				"items": [{"$skip": offset}, {"$limit": limit}],
				"total": [{"$count": "count"}],
			}
		},
	]
	cursor = await db["quiz_questions"].aggregate(pipeline)
	rows = await cursor.to_list(length=1)
	facet = rows[0] if rows else {}
	items = [
		{
			"key": row.get("_id") or "",
			"title": row.get("title") or "",
			"author": row.get("author") or "",
			"source": row.get("source"),
			"uri": row.get("uri"),
			"isrc": row.get("isrc"),
			**_question_stat_item(row),
		}
		for row in facet.get("items", [])
	]
	return {"items": items, "total": _first_count(facet.get("total"))}


@router.get("/users")
async def quiz_users(
	db: DbDep,
	days: Annotated[int | None, Query(ge=1, le=365)] = None,
	guild_id: Annotated[int | None, Query()] = None,
	sort: Annotated[Literal["correct", "accuracy", "participated"], Query()] = "correct",
	limit: Annotated[int, Query(ge=1, le=STATS_LIMIT)] = DEFAULT_LIMIT,
	offset: Annotated[int, Query(ge=0)] = 0,
) -> dict:
	"""ユーザーごとの参加問題数・正解数・誤答数・正答率を返す"""
	events = {
		"$concatArrays": [
			{
				"$cond": [
					{"$ne": [{"$ifNull": ["$correct_user_id", None]}, None]},
					[{"user_id": "$correct_user_id", "correct": 1, "wrong": 0, "participated": 0}],
					[],
				]
			},
			{
				"$map": {
					"input": {"$ifNull": ["$wrong_attempts", []]},
					"as": "w",
					"in": {"user_id": "$$w.user_id", "correct": 0, "wrong": 1, "participated": 0},
				}
			},
			{
				"$map": {
					"input": {"$ifNull": ["$participant_ids", []]},
					"as": "p",
					"in": {"user_id": "$$p", "correct": 0, "wrong": 0, "participated": 1},
				}
			},
		]
	}
	pipeline: list[dict] = [
		{"$match": _match(days, guild_id, field="started_at")},
		{"$project": {"_id": 0, "events": events}},
		{"$unwind": "$events"},
		{
			"$group": {
				"_id": "$events.user_id",
				"participated": {"$sum": "$events.participated"},
				"correct": {"$sum": "$events.correct"},
				"wrong": {"$sum": "$events.wrong"},
			}
		},
	]
	if sort == "accuracy":
		pipeline.append(_accuracy_ratio_stage("participated"))
	pipeline += [
		{"$sort": _user_sort(sort)},
		{
			"$facet": {
				"items": [{"$skip": offset}, {"$limit": limit}],
				"total": [{"$count": "count"}],
			}
		},
	]
	cursor = await db["quiz_questions"].aggregate(pipeline)
	rows = await cursor.to_list(length=1)
	facet = rows[0] if rows else {}
	items = []
	for row in facet.get("items", []):
		correct = _int_field(row, "correct")
		participated = _int_field(row, "participated")
		items.append(
			{
				"user_id": id_str(row.get("_id")),
				"participated": participated,
				"correct": correct,
				"wrong": _int_field(row, "wrong"),
				"accuracy": accuracy_percent(correct, participated),
			}
		)
	return {"items": items, "total": _first_count(facet.get("total"))}


@router.get("/users/{user_id}/artists")
async def quiz_user_artists(
	user_id: int,
	db: DbDep,
	days: Annotated[int | None, Query(ge=1, le=365)] = None,
	guild_id: Annotated[int | None, Query()] = None,
	limit: Annotated[int, Query(ge=1, le=USER_ARTIST_LIMIT)] = 10,
) -> dict:
	"""ユーザーのアーティスト別実績を返す (正解数降順)"""
	match = _match(days, guild_id, field="started_at")
	match["track.author"] = {"$exists": True, "$type": "string", "$ne": ""}
	match["$or"] = [
		{"correct_user_id": user_id},
		{"wrong_attempts.user_id": user_id},
		{"participant_ids": user_id},
	]
	pipeline = [
		{"$match": match},
		{
			"$project": {
				"_id": 0,
				"author": "$track.author",
				"correct": {"$cond": [{"$eq": ["$correct_user_id", user_id]}, 1, 0]},
				"wrong": {
					"$size": {
						"$filter": {
							"input": {"$ifNull": ["$wrong_attempts", []]},
							"as": "w",
							"cond": {"$eq": ["$$w.user_id", user_id]},
						}
					}
				},
				"participated": {"$cond": [{"$in": [user_id, {"$ifNull": ["$participant_ids", []]}]}, 1, 0]},
			}
		},
		{
			"$group": {
				"_id": "$author",
				"correct": {"$sum": "$correct"},
				"wrong": {"$sum": "$wrong"},
				"participated": {"$sum": "$participated"},
			}
		},
		{"$sort": {"correct": -1, "participated": -1, "_id": 1}},
		{"$limit": limit},
	]
	cursor = await db["quiz_questions"].aggregate(pipeline)
	rows = await cursor.to_list(length=limit)
	items = [
		{
			"author": row.get("_id") or "",
			"correct": _int_field(row, "correct"),
			"wrong": _int_field(row, "wrong"),
			"participated": _int_field(row, "participated"),
		}
		for row in rows
	]
	return {"user_id": str(user_id), "items": items}
