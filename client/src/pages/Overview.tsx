import { useQuery } from "@tanstack/react-query";

import { api } from "../api";
import { SessionStrip } from "../components/SessionStrip";
import { EmptyState, EqualizerBars, ErrorNotice, Loading, PageHeader, Panel, StatCard, Status } from "../components/ui";
import { formatNumber, formatRelative, formatUptime } from "../format";

export function Overview() {
	const query = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: 15_000 });

	if (query.isLoading) {
		return <Loading />;
	}
	if (query.error) {
		return <ErrorNotice error={query.error} />;
	}

	const status = query.data?.status;

	return (
		<>
			<PageHeader title="概要" description={status ? `最終更新: ${formatRelative(status.updated_at)}` : "Bot の稼働状況"} />

			{!status ? (
				<Panel>
					<EmptyState title="稼働状況がまだ記録されていません" hint="Bot が起動すると、ここに状態が表示されます" />
				</Panel>
			) : (
				<div className="space-y-4">
					<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
						<StatCard label="サーバー" value={formatNumber(status.guild_count)} />
						<StatCard label="ユーザー" value={formatNumber(status.user_count)} />
						<StatCard
							label="実行中のクイズ"
							value={formatNumber(status.active_sessions.length)}
							tone={status.active_sessions.length > 0 ? "blue" : "slate"}
						/>
						<StatCard
							label="レイテンシ"
							value={`${formatNumber(status.latency_ms)}ms`}
							tone={status.latency_ms >= 200 ? "amber" : "slate"}
						/>
					</div>

					<Panel
						title="実行中のクイズ"
						bodyClassName="p-3 sm:p-4"
						action={
							status.active_sessions.length > 0 ? (
								<span className="flex items-center gap-2.5">
									<EqualizerBars />
									<span className="font-mono text-xs tabular-nums text-fg-3">{status.active_sessions.length} 件</span>
								</span>
							) : null
						}
					>
						{status.active_sessions.length === 0 ? (
							<EmptyState title="実行中のクイズはありません" hint="/play でクイズが始まると、ここにリアルタイムで表示されます" />
						) : (
							<div className="grid grid-cols-1 gap-2 md:grid-cols-2 2xl:grid-cols-3">
								{status.active_sessions.map((session) => (
									<SessionStrip key={session.guild_id} session={session} />
								))}
							</div>
						)}
					</Panel>

					<div className="grid gap-4 lg:grid-cols-2">
						<Panel title="Lavalink ノード">
							{status.lavalink.length === 0 ? (
								<EmptyState title="ノードが登録されていません" />
							) : (
								<ul className="space-y-2">
									{status.lavalink.map((node) => (
										<li
											key={node.id}
											className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line bg-base-100/60 px-4 py-2.5 text-sm"
										>
											<div className="flex items-center gap-2.5">
												<Status
													tone={node.connected ? "green" : node.connecting ? "amber" : "red"}
													blink={node.connecting}
													className="text-fg"
												>
													{node.id}
												</Status>
												<span className="text-xs text-fg-3">
													{node.connected ? "接続中" : node.connecting ? "接続処理中" : "未接続"}
												</span>
											</div>
											<span className="font-mono text-xs tabular-nums text-fg-3">
												再生 {node.playing_players ?? "-"} / 接続 {node.players ?? "-"}
											</span>
										</li>
									))}
								</ul>
							)}
						</Panel>

						<Panel title="Bot">
							<dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm">
								<div>
									<dt className="text-xs text-fg-3">バージョン</dt>
									<dd className="mt-1 font-mono text-xs tabular-nums">v{status.version}</dd>
								</div>
								<div>
									<dt className="text-xs text-fg-3">コミット</dt>
									<dd className="mt-1 font-mono text-xs">{status.commit}</dd>
								</div>
								<div>
									<dt className="text-xs text-fg-3">稼働時間</dt>
									<dd className="mt-1 tabular-nums">{formatUptime(status.started_at)}</dd>
								</div>
								<div>
									<dt className="text-xs text-fg-3">起動</dt>
									<dd className="mt-1 text-xs text-fg-2">{formatRelative(status.started_at)}</dd>
								</div>
							</dl>
						</Panel>
					</div>
				</div>
			)}
		</>
	);
}
