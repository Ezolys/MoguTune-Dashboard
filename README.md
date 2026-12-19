# MoguTune Dashboard

[MoguTune](https://github.com/Ezolys/MoguTune) の管理ダッシュボード。Bot とは独立したコンテナで動作し、Bot が MongoDB に書き込むテレメトリ (`command_logs` / `internal_errors` / `bot_status` / `guilds` / `quiz_history` / `quiz_questions`) を表示します。書き込みはメンテナンスモードの `bot_state` (`_id = "maintenance"`) と、`BACKEND_API_URL` 経由で Backend API (MoguTune-API) に送るフィードバック修正 (楽曲名・サビ位置の手動上書き) のみです。

## 構成

- `server/` — FastAPI + uv。Cloudflare Access の JWT 検証、MongoDB の aggregation 集計、ビルド済みクライアントの静的配信
- `client/` — React 19 + Vite + TypeScript + Tailwind v4 + DaisyUI 5 + TanStack Query + Recharts
- `Dockerfile` — client を build して server の `/app/static` に同梱するマルチステージビルド

## ローカル開発

### サーバー

```bash
cd server
uv sync
DB_URI=mongodb://... DASHBOARD_AUTH_DISABLED=true uv run uvicorn mogutune_dashboard.main:app --port 8787
```

`DB_URI` は必須です。`DASHBOARD_AUTH_DISABLED=true` は開発時のみ使用してください (認証を完全にスキップします)。

### クライアント

```bash
cd client
npm install
npm run dev
```

`http://localhost:5173` で開きます。`/api` は `http://localhost:8787` へプロキシされます (`VITE_API_TARGET` で変更可)。

## デプロイ

```bash
cp .env.example .env  # 必須項目を設定
docker compose up -d --build
```

`127.0.0.1:${DASHBOARD_PORT:-8787}` にのみ公開されます。Cloudflare Tunnel (cloudflared) の ingress からこのポートへルーティングし、Cloudflare Access (Zero Trust) でアプリケーションを保護してください。オリジン側でも `Cf-Access-Jwt-Assertion` を JWKS 検証し、更新系リクエストは Origin チェックで CSRF 対策します。

## 環境変数

| 変数 | 必須 | 説明 |
|---|---|---|
| `DB_URI` | ✓ | MongoDB の接続先 (Bot と同じ) |
| `DB_NAME` | | データベース名 (デフォルト: `mogutune`) |
| `CF_ACCESS_TEAM_DOMAIN` | ✓ | Cloudflare Access のチームドメイン (`https://<team>.cloudflareaccess.com`) |
| `CF_ACCESS_AUD` | ✓ | Access アプリケーションの AUD タグ |
| `DASHBOARD_ALLOWED_EMAILS` | | 追加の許可メールアドレス (カンマ区切り) |
| `DASHBOARD_ALLOWED_ORIGINS` | | CSRF チェックで許可する Origin (カンマ区切り。デフォルト: リクエストのホスト) |
| `DASHBOARD_TIMEZONE` | | 日次集計のタイムゾーン (デフォルト: `Asia/Tokyo`) |
| `DASHBOARD_AUTH_DISABLED` | | 認証を無効化 (開発時のみ。デフォルト: `false`) |
| `DASHBOARD_PORT` | | 公開ポート (デフォルト: `8787`) |
| `DASHBOARD_STATIC_DIR` | | 静的ファイルのディレクトリ (デフォルト: `client/dist`) |
| `BACKEND_API_URL` | | バックエンド API (MoguTune-API) の URL (例: `http://muscat:2334`)。サビ解析・フィードバック画面用 |
| `BACKEND_API_SECRET` | | バックエンド API の `Secret` ヘッダー値 |

## 開発コマンド

```bash
# サーバー
cd server
uv run ruff check .
uv run ruff format .
uv run pytest

# クライアント
cd client
npm run build   # tsc --noEmit + vite build
```

## API

`/api/status` `/api/guilds` `/api/commands/*` `/api/quiz/*` `/api/errors/*` `/api/analysis/*` `/api/feedback` `/api/feedback/{id}` `/api/feedback/{id}/title` `/api/feedback/{id}/chorus` `/api/overrides/*` `/api/maintenance` `/healthz`

## ライセンス

MIT ([LICENSE](./LICENSE))。サードパーティコンテンツは [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) を参照してください。
