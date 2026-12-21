# Copyright (c) 2026 Milkeyyy

"""集計エンドポイントの回帰テスト (pymongo async の aggregate 呼び出し検証)"""

from __future__ import annotations

import datetime

import pytest

from mogutune_dashboard.config import Settings
from mogutune_dashboard.routers import commands, errors, quiz, quiz_stats


class FakeCursor:
	"""AsyncCommandCursor の最小スタブ"""

	def __init__(self, rows: list[dict]) -> None:
		self._rows = rows

	async def to_list(self, length: int | None = None) -> list[dict]:
		return self._rows[:length] if length is not None else list(self._rows)


class FakeCollection:
	"""AsyncCollection の最小スタブ (aggregate のみ実装)"""

	def __init__(self, rows: list[dict]) -> None:
		self.rows = rows
		self.pipelines: list[list[dict]] = []

	async def aggregate(self, pipeline: list[dict]) -> FakeCursor:
		# await せずに使うと AttributeError になるため、テストで呼び出し方を検証する
		self.pipelines.append(pipeline)
		return FakeCursor(self.rows)


class FakeDb:
	"""AsyncDatabase の最小スタブ"""

	def __init__(self, collections: dict[str, FakeCollection]) -> None:
		self.collections = collections

	def __getitem__(self, name: str) -> FakeCollection:
		return self.collections[name]


@pytest.fixture(autouse=True)
def settings(monkeypatch: pytest.MonkeyPatch) -> Settings:
	"""集計 API が参照する設定を固定する"""
	value = Settings(
		db_uri="mongodb://localhost:27017",
		db_name="mogutune",
		cf_access_team_domain="",
		cf_access_aud="",
		allowed_emails=frozenset(),
		auth_disabled=True,
		timezone="UTC",
		static_dir=".",
		allowed_origins=frozenset(),
	)
	monkeypatch.setattr(commands, "get_settings", lambda: value)
	monkeypatch.setattr(quiz, "get_settings", lambda: value)
	monkeypatch.setattr(errors, "get_settings", lambda: value)
	return value


async def test_command_summary_aggregates() -> None:
	facet = {
		"total": [{"count": 10}],
		"errors": [{"count": 2}],
		"by_command": [{"_id": "play", "count": 8, "errors": 1}],
		"by_day": [{"_id": "2026-01-01", "count": 10, "errors": 2}],
		"by_guild": [{"_id": 1234567890123456789, "guild_name": "test", "count": 10}],
	}
	collection = FakeCollection([facet])
	result = await commands.command_summary(db=FakeDb({"command_logs": collection}), days=7, guild_id=None)

	assert result["total"] == 10
	assert result["errors"] == 2
	assert result["success_rate"] == 80.0
	assert result["by_command"] == [{"command": "play", "count": 8, "errors": 1}]
	assert result["by_guild"] == [{"guild_id": "1234567890123456789", "guild_name": "test", "count": 10}]
	assert len(result["by_day"]) == 7
	# $match が期間指定つきで組み立てられていること
	assert collection.pipelines[0][0]["$match"]["created_at"]["$gte"] is not None


async def test_quiz_summary_aggregates() -> None:
	facet = {
		"total": [{"count": 5}],
		"completed": [{"count": 4}],
		"participants": [{"count": 12}],
		"by_day": [{"_id": "2026-01-01", "count": 5, "participants": 12}],
	}
	collection = FakeCollection([facet])
	result = await quiz.quiz_summary(db=FakeDb({"quiz_history": collection}), days=30, guild_id=None)

	assert result["total"] == 5
	assert result["completed"] == 4
	assert result["participants"] == 12
	assert len(result["by_day"]) == 30


async def test_quiz_guilds_aggregates() -> None:
	rows = [
		{
			"_id": 1234567890123456789,
			"guild_name": "Guild A",
			"quizzes": 5,
			"completed": 4,
			"questions": 30,
			"participants": 12,
			"last_ended_at": datetime.datetime(2026, 1, 2, tzinfo=datetime.UTC),
		}
	]
	collection = FakeCollection(rows)
	result = await quiz_stats.quiz_guilds(db=FakeDb({"quiz_history": collection}), days=30, guild_id=None)

	assert result["total"] == 1
	assert result["items"][0]["guild_id"] == "1234567890123456789"
	assert result["items"][0]["last_ended_at"] == "2026-01-02T00:00:00+00:00"
	assert collection.pipelines[0][0]["$match"]["ended_at"]["$gte"] is not None


async def test_quiz_playlists_aggregates() -> None:
	facet = {
		"items": [
			{
				"_id": "spotify:playlist:ABC",
				"name": "Best",
				"kind": "playlist",
				"source": "spotify",
				"track_total": 20,
				"quizzes": 3,
				"completed": 2,
				"questions": 25,
				"participants": 9,
				"last_used_at": datetime.datetime(2026, 1, 3, tzinfo=datetime.UTC),
			}
		],
		"total": [{"count": 1}],
	}
	collection = FakeCollection([facet])
	result = await quiz_stats.quiz_playlists(db=FakeDb({"quiz_history": collection}), days=None, guild_id=1, limit=20, offset=0)

	assert result["total"] == 1
	assert result["items"][0]["key"] == "spotify:playlist:ABC"
	assert result["items"][0]["name"] == "Best"
	assert result["items"][0]["questions"] == 25
	assert result["items"][0]["last_used_at"] == "2026-01-03T00:00:00+00:00"
	pipeline = collection.pipelines[0]
	assert "ended_at" not in pipeline[0]["$match"]
	assert pipeline[0]["$match"]["guild_id"] == 1
	assert pipeline[0]["$match"]["playlist.key"]["$exists"] is True
	assert pipeline[-1]["$facet"]["items"] == [{"$skip": 0}, {"$limit": 20}]


async def test_quiz_artists_aggregates() -> None:
	facet = {
		"items": [
			{
				"_id": "Artist A",
				"asked": 10,
				"resolved": 8,
				"correct": 6,
				"wrong": 3,
				"skipped": 1,
				"timed_out": 1,
				"playback_error": 1,
				"unfinished": 1,
			}
		],
		"total": [{"count": 1}],
	}
	collection = FakeCollection([facet])
	result = await quiz_stats.quiz_artists(
		db=FakeDb({"quiz_questions": collection}), days=30, guild_id=None, sort="accuracy", limit=50, offset=0
	)

	assert result["total"] == 1
	assert result["items"][0]["author"] == "Artist A"
	assert result["items"][0]["accuracy"] == 75.0
	assert result["items"][0]["resolved"] == 8
	assert any("accuracy_ratio" in stage.get("$addFields", {}) for stage in collection.pipelines[0])


async def test_quiz_tracks_aggregates() -> None:
	facet = {
		"items": [
			{
				"_id": "isrc:JP123",
				"title": "Song",
				"author": "Artist",
				"source": "spotify",
				"uri": "spotify:track:x",
				"isrc": "JP123",
				"asked": 2,
				"resolved": 0,
				"correct": 0,
				"wrong": 0,
				"skipped": 0,
				"timed_out": 0,
				"playback_error": 1,
				"unfinished": 1,
			}
		],
		"total": [{"count": 1}],
	}
	result = await quiz_stats.quiz_tracks(
		db=FakeDb({"quiz_questions": FakeCollection([facet])}), days=None, guild_id=None, sort="asked", limit=50, offset=0
	)

	assert result["items"][0]["key"] == "isrc:JP123"
	assert result["items"][0]["title"] == "Song"
	assert result["items"][0]["accuracy"] is None


async def test_quiz_users_aggregates() -> None:
	facet = {
		"items": [{"_id": 1234567890123456789, "participated": 10, "correct": 7, "wrong": 2}],
		"total": [{"count": 1}],
	}
	collection = FakeCollection([facet])
	result = await quiz_stats.quiz_users(
		db=FakeDb({"quiz_questions": collection}), days=30, guild_id=None, sort="accuracy", limit=50, offset=0
	)

	assert result["total"] == 1
	assert result["items"][0] == {
		"user_id": "1234567890123456789",
		"participated": 10,
		"correct": 7,
		"wrong": 2,
		"accuracy": 70.0,
	}
	assert any("accuracy_ratio" in stage.get("$addFields", {}) for stage in collection.pipelines[0])


async def test_quiz_user_artists_aggregates() -> None:
	rows = [{"_id": "Artist", "correct": 4, "wrong": 1, "participated": 6}]
	collection = FakeCollection(rows)
	user_id = 1234567890123456789
	result = await quiz_stats.quiz_user_artists(user_id=user_id, db=FakeDb({"quiz_questions": collection}), days=None, guild_id=2, limit=5)

	assert result == {
		"user_id": "1234567890123456789",
		"items": [{"author": "Artist", "correct": 4, "wrong": 1, "participated": 6}],
	}
	pipeline = collection.pipelines[0]
	assert pipeline[0]["$match"]["guild_id"] == 2
	assert pipeline[0]["$match"]["$or"] == [
		{"correct_user_id": user_id},
		{"wrong_attempts.user_id": user_id},
		{"participant_ids": user_id},
	]


def test_id_fields_are_serialized_as_strings() -> None:
	log = commands._command_log_item(
		{
			"_id": "log",
			"guild_id": 1234567890123456789,
			"user_id": 1234567890123456790,
			"channel_id": None,
		}
	)
	assert log["guild_id"] == "1234567890123456789"
	assert log["user_id"] == "1234567890123456790"
	assert log["channel_id"] is None

	history = quiz._quiz_history_item(
		{
			"_id": "history",
			"guild_id": 1234567890123456789,
			"channel_id": 1234567890123456791,
			"owner_id": 1234567890123456792,
			"participants": [1234567890123456793, 1234567890123456794],
		}
	)
	assert history["guild_id"] == "1234567890123456789"
	assert history["channel_id"] == "1234567890123456791"
	assert history["owner_id"] == "1234567890123456792"
	assert history["participants"] == ["1234567890123456793", "1234567890123456794"]

	error = errors._error_item({"_id": "code", "guild_id": 1234567890123456789, "user_id": 1234567890123456790})
	assert error["error_code"] == "code"
	assert error["guild_id"] == "1234567890123456789"
	assert error["user_id"] == "1234567890123456790"


async def test_error_summary_aggregates() -> None:
	facet = {
		"total": [{"count": 3}],
		"last_24h": [{"count": 1}],
		"by_day": [{"_id": "2026-01-01", "count": 3}],
		"by_source": [{"_id": "QuizCommands.play", "count": 2}],
		"signatures": [
			{
				"_id": "hash",
				"count": 2,
				"source": "QuizCommands.play",
				"description": "desc",
				"error_code": "01900000-0000-7000-8000-000000000001",
				"last_seen": datetime.datetime(2026, 1, 1, tzinfo=datetime.UTC),
			}
		],
	}
	collection = FakeCollection([facet])
	result = await errors.error_summary(db=FakeDb({"internal_errors": collection}), days=30)

	assert result["total"] == 3
	assert result["last_24h"] == 1
	assert result["by_source"] == [{"source": "QuizCommands.play", "count": 2}]
	assert result["signatures"][0]["last_seen"] == "2026-01-01T00:00:00+00:00"
	assert len(result["by_day"]) == 30
