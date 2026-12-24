# Copyright (c) 2026 Milkeyyy

"""バックエンド URL へ結合するパスパラメータの検証"""

from __future__ import annotations

from fastapi import HTTPException

REJECTED_SEGMENTS = frozenset({"", ".", ".."})


def check_path_param(value: str, name: str) -> str:
	"""バックエンド URL に結合するパスパラメータを検証する (ドットセグメント等は 400)

	httpx がパス正規化で /xxx/.. を解決してしまうため、意図しないバックエンド経路へ
	到達させないために拒否する (quote してもドットはエンコードされない)
	"""
	if value in REJECTED_SEGMENTS:
		raise HTTPException(status_code=400, detail=f"不正な {name} です")
	return value
