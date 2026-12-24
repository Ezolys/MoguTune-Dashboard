# ---- クライアント (React) のビルド ----
FROM node:22-alpine AS client-build

WORKDIR /client
# .npmrc (ignore-scripts=true) を依存インストール前に配置して lifecycle script を抑止する
COPY client/package.json client/package-lock.json client/.npmrc ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- サーバー (FastAPI) ----
FROM python:3.13-slim-bookworm

ENV PYTHONUNBUFFERED=1 \
	UV_LINK_MODE=copy \
	UV_COMPILE_BYTECODE=1

WORKDIR /app

RUN pip install --no-cache-dir uv

# 依存関係のみ先にインストールしてレイヤーをキャッシュする
COPY server/pyproject.toml server/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY server/src /app/src
RUN uv sync --frozen --no-dev

# ビルド済みクライアントを FastAPI が静的配信する
COPY --from=client-build /client/dist /app/static

ENV PATH="/app/.venv/bin:$PATH" \
	DASHBOARD_STATIC_DIR=/app/static

EXPOSE 8787
CMD ["uvicorn", "mogutune_dashboard.main:app", "--host", "0.0.0.0", "--port", "8787"]
