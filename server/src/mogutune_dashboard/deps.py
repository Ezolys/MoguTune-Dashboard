# Copyright (c) 2026 Milkeyyy

"""FastAPI の共通依存関係"""

from __future__ import annotations

from typing import Annotated

import httpx2 as httpx
from fastapi import Depends, Request
from pymongo.asynchronous.database import AsyncDatabase

from mogutune_dashboard.db import get_db

DbDep = Annotated[AsyncDatabase, Depends(get_db)]


def get_http(request: Request) -> httpx.AsyncClient:
	"""リクエストからバックエンド通信用の HTTP クライアントを取得する"""
	return request.app.state.http


HttpDep = Annotated[httpx.AsyncClient, Depends(get_http)]
