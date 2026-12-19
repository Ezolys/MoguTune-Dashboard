# AGENTS.md

## 開発コマンド

```bash
# サーバー (server)
uv sync
uv run ruff check .
uv run ruff format .
uv run pytest

# クライアント (client)
npm install
npm run dev
npm run build   # tsc --noEmit + vite build
```

## 構成

- `server/src/mogutune_dashboard/`: FastAPI。`config.py` 環境変数、`db.py` MongoDB、`access.py` Cloudflare Access (JWKS) 検証、`routers/` API、`utils.py` 集計ヘルパー
- `client/src/`: React。`api.ts` API 呼び出し、`pages/` 各画面、`components/` 共通 UI とチャート、`index.css` に DaisyUI テーマ
- `Dockerfile`: マルチステージ (client build → FastAPI が `/app/static` を配信)。`compose.yml` で `127.0.0.1:${DASHBOARD_PORT:-8787}` に公開

## 認証・セキュリティ

認証は Cloudflare Access に一任する。オリジン側でも `Cf-Access-Jwt-Assertion` を JWKS 検証 (`access.py`) し、`DASHBOARD_ALLOWED_EMAILS` で追加制限する。更新系リクエストは Origin チェックで CSRF 対策する (`main.py`)。`DASHBOARD_AUTH_DISABLED=true` は開発時のみ。

## データ

Bot が書き込む MongoDB コレクション (`command_logs` / `internal_errors` / `bot_status` / `guilds` / `quiz_history` / `quiz_questions` / `bot_state`) を読み取り専用で参照する。書き込むのは `bot_state` の `_id = "maintenance"` (メンテナンス状態) と `_id = "dashboard"` (起動時に保存する自身の `version`、Bot の `/about` 用) のみ。日付の区切りは `DASHBOARD_TIMEZONE` (デフォルト Asia/Tokyo) で、集計は MongoDB の aggregation を使う。サビ解析の一覧・詳細・手動投入は MoguTune-API へ、フィードバックの閲覧・修正・削除は MoguTune-API へサーバー経由でプロキシする (`BACKEND_API_URL` / `BACKEND_API_SECRET`、未設定時は 503、フィードバック修正時は `updated_by` に認証ユーザーの `display_name` を渡す。削除は上書きが無い報告のみで、バックエンドの 409 をそのまま返す)。API は `/api/status` `/api/guilds` `/api/commands/*` `/api/quiz/*` (`/api/quiz/summary` `/api/quiz/history` `/api/quiz/active` と統計用の `/api/quiz/guilds` `/api/quiz/playlists` `/api/quiz/artists` `/api/quiz/tracks` `/api/quiz/users` `/api/quiz/users/{user_id}/artists`) `/api/errors/*` `/api/analysis/*` `/api/feedback` `/api/feedback/{id}` `/api/feedback/{id}/title` `/api/feedback/{id}/chorus` `/api/overrides/*` `/api/maintenance`。
