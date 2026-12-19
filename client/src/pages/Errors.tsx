import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { api } from "../api";
import { AXIS_TICK, CHART, TOOLTIP_PROPS } from "../components/chart";
import { Badge, EmptyState, ErrorNotice, Loading, MONO_CELL, Modal, PageHeader, Pagination, Panel, StatCard, TABLE_CLASS } from "../components/ui";
import { formatDateTime, formatNumber, formatRelative, truncate } from "../format";

const LIMIT = 50;

export function Errors() {
	const [offset, setOffset] = useState(0);
	const [source, setSource] = useState("");
	const [selected, setSelected] = useState<string | null>(null);

	const summaryQuery = useQuery({ queryKey: ["errors", "summary", 30], queryFn: () => api.errorSummary(30) });
	const listQuery = useQuery({
		queryKey: ["errors", "list", offset, source],
		queryFn: () => api.errors({ limit: LIMIT, offset, source: source || undefined }),
	});
	const detailQuery = useQuery({
		queryKey: ["errors", "detail", selected],
		queryFn: () => api.errorDetail(selected ?? ""),
		enabled: selected !== null,
	});

	const summary = summaryQuery.data;
	const list = listQuery.data;
	const detail = detailQuery.data;

	return (
		<>
			<PageHeader title="エラー" description="内部エラーの発生状況（直近30日）" />

			{summaryQuery.error && <ErrorNotice error={summaryQuery.error} />}

			{summary && (
				<div className="space-y-4">
					<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
						<StatCard label="エラー（30日）" value={formatNumber(summary.total)} tone={summary.total > 0 ? "red" : "slate"} />
						<StatCard label="直近24時間" value={formatNumber(summary.last_24h)} tone={summary.last_24h > 0 ? "red" : "slate"} />
						<StatCard label="シグネチャ" value={formatNumber(summary.signatures.length)} />
						<StatCard label="発生元" value={formatNumber(summary.by_source.length)} />
					</div>

					<Panel title="日別の発生数">
						<div className="h-64">
							<ResponsiveContainer width="100%" height="100%">
								<AreaChart data={summary.by_day}>
									<CartesianGrid vertical={false} stroke={CHART.grid} />
									<XAxis dataKey="date" tick={AXIS_TICK} minTickGap={28} tickFormatter={(value: string) => value.slice(5)} />
									<YAxis tick={AXIS_TICK} allowDecimals={false} width={32} />
									<Tooltip {...TOOLTIP_PROPS} />
									<Area
										type="monotone"
										dataKey="count"
										name="発生数"
										stroke={CHART.error}
										strokeWidth={2}
										fill={CHART.error}
										fillOpacity={0.12}
									/>
								</AreaChart>
							</ResponsiveContainer>
						</div>
					</Panel>

					<div className="grid gap-4 lg:grid-cols-2">
						<Panel title="種類別（トレースバックのシグネチャ）">
							{summary.signatures.length === 0 ? (
								<EmptyState title="エラーは記録されていません" hint="問題が起きると、ここにトレースバックとともに残ります" />
							) : (
								<ul className="space-y-2">
									{summary.signatures.map((signature) => (
										<li key={signature._id}>
											<button
												type="button"
												className="w-full rounded-lg border border-line bg-base-100/60 px-4 py-2.5 text-left transition-colors hover:bg-base-100"
												onClick={() => setSelected(signature.error_code)}
											>
												<div className="flex items-center justify-between gap-2">
													<span className="truncate font-mono text-xs text-fg-2">{signature.source || "（不明）"}</span>
													<span className="shrink-0 font-mono text-xs tabular-nums text-fg-2">{signature.count} 回</span>
												</div>
												<p className="mt-1 truncate text-xs text-fg-2">{truncate(signature.description || "-", 90)}</p>
												<p className="mt-1 font-mono text-xs text-fg-3">最終発生: {formatRelative(signature.last_seen)}</p>
											</button>
										</li>
									))}
								</ul>
							)}
						</Panel>

						<Panel title="発生元別">
							{summary.by_source.length === 0 ? (
								<EmptyState />
							) : (
								<ul className="space-y-2">
									{summary.by_source.map((row) => (
										<li
											key={row.source}
											className="flex items-center justify-between gap-2 rounded-lg border border-line bg-base-100/60 px-4 py-2.5"
										>
											<span className="truncate font-mono text-xs text-fg-2">{row.source}</span>
											<span className="font-mono text-xs tabular-nums text-fg">{formatNumber(row.count)}</span>
										</li>
									))}
								</ul>
							)}
						</Panel>
					</div>
				</div>
			)}

			<div className="mt-4">
				<Panel
					title="発生履歴"
					action={
						<select
							className="select select-sm"
							aria-label="発生元で絞り込み"
							value={source}
							onChange={(event) => {
								setSource(event.target.value);
								setOffset(0);
							}}
						>
							<option value="">すべての発生元</option>
							{(summary?.by_source ?? []).map((row) => (
								<option key={row.source} value={row.source}>
									{row.source}
								</option>
							))}
						</select>
					}
				>
					{listQuery.isLoading ? (
						<Loading />
					) : listQuery.error ? (
						<ErrorNotice error={listQuery.error} />
					) : !list || list.items.length === 0 ? (
						<EmptyState title="発生履歴がありません" />
					) : (
						<>
							<div className="overflow-x-auto">
								<table className={TABLE_CLASS}>
									<thead>
										<tr>
											<th>日時</th>
											<th>発生元</th>
											<th>概要</th>
											<th>エラーコード</th>
										</tr>
									</thead>
									<tbody>
										{list.items.map((item) => (
											<tr
												key={item.error_code}
												className="clickable"
												tabIndex={0}
												onClick={() => setSelected(item.error_code)}
												onKeyDown={(event) => {
													if (event.key === "Enter" || event.key === " ") {
														event.preventDefault();
														setSelected(item.error_code);
													}
												}}
											>
												<td className={`${MONO_CELL} whitespace-nowrap text-fg-3`}>{formatDateTime(item.created_at)}</td>
												<td className="font-mono text-xs text-fg-2">{item.source || "-"}</td>
												<td className="max-w-md truncate text-xs text-fg-2">{truncate(item.description || "-", 100)}</td>
												<td className={`${MONO_CELL} text-fg-3`}>{item.error_code.slice(0, 8)}…</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
							<Pagination total={list.total} limit={LIMIT} offset={offset} onChange={setOffset} />
						</>
					)}
				</Panel>
			</div>

			{selected !== null && (
				<Modal
					label="エラー詳細"
					title="エラー詳細"
					meta={detail ? `${formatDateTime(detail.created_at)} ・ ${detail.source || "（不明）"}` : undefined}
					onClose={() => setSelected(null)}
				>
					{detailQuery.isLoading ? (
						<div className="mt-4">
							<Loading />
						</div>
					) : detailQuery.error ? (
						<div className="mt-4">
							<ErrorNotice error={detailQuery.error} />
						</div>
					) : detail ? (
						<div className="mt-5 space-y-4">
							<div className="flex flex-wrap gap-2">
								<Badge tone="slate">コード {detail.error_code.slice(0, 8)}…</Badge>
								{detail.command && <Badge tone="blue">/{detail.command}</Badge>}
								{detail.guild_id && <Badge tone="slate">サーバー {detail.guild_id}</Badge>}
								{detail.user_id && <Badge tone="slate">ユーザー {detail.user_id}</Badge>}
							</div>
							{detail.description && (
								<pre className="max-h-40 overflow-auto rounded-lg border border-line bg-base-100 p-4 font-mono text-xs whitespace-pre-wrap text-fg-2">
									{detail.description}
								</pre>
							)}
							<pre className="max-h-96 overflow-auto rounded-lg border border-line bg-base-100 p-4 font-mono text-xs whitespace-pre-wrap text-fg-2">
								{detail.traceback || "（トレースバックなし）"}
							</pre>
						</div>
					) : null}
				</Modal>
			)}
		</>
	);
}
