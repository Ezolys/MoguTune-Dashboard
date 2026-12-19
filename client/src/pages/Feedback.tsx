import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Trash2, X } from "lucide-react";
import { useEffect, useState } from "react";

import { api } from "../api";
import { Badge, EmptyState, ErrorNotice, Loading, MONO_CELL, PageHeader, Pagination, Panel, TABLE_CLASS } from "../components/ui";
import { formatDateTime, truncate } from "../format";
import type { FeedbackItem, FeedbackStatus, FeedbackType } from "../types";

const LIMIT = 50;

const TYPE_LABEL: Record<FeedbackType, string> = {
	title: "楽曲名",
	chorus: "サビ位置",
	other: "その他",
};

const STATUS_LABEL: Record<FeedbackStatus, string> = {
	open: "未対応",
	resolved: "対応済み",
};

function parseTimeInput(value: string): number | null {
	const text = value.trim();
	if (!text) {
		return null;
	}
	const parts = text.split(":");
	if (parts.some((part) => part.trim() === "")) {
		return null;
	}
	const numbers = parts.map((part) => Number(part));
	if (numbers.some((number) => !Number.isFinite(number) || number < 0)) {
		return null;
	}
	return numbers.reduce((total, number) => total * 60 + number, 0);
}

function formatSecondsInput(value: number | null | undefined): string {
	if (value === null || value === undefined) {
		return "";
	}
	return Number.isInteger(value) ? String(value) : value.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

function formatChorusRange(start: number, end: number | null): string {
	return end === null ? `${start.toFixed(2)} 秒` : `${start.toFixed(2)} 秒 〜 ${end.toFixed(2)} 秒`;
}

function videoLink(item: FeedbackItem): string | null {
	if (item.uri) {
		return item.uri;
	}
	if (item.video_id) {
		return `https://www.youtube.com/watch?v=${item.video_id}`;
	}
	return null;
}

function errorMessage(error: unknown, fallback = "保存に失敗しました"): string {
	return error instanceof Error ? error.message : fallback;
}

export function Feedback() {
	const queryClient = useQueryClient();
	const [offset, setOffset] = useState(0);
	const [typeFilter, setTypeFilter] = useState<"" | FeedbackType>("");
	const [statusFilter, setStatusFilter] = useState<"" | FeedbackStatus>("");
	const [selectedId, setSelectedId] = useState<string | null>(null);

	const query = useQuery({
		queryKey: ["feedback", offset, typeFilter, statusFilter],
		queryFn: () =>
			api.feedback({
				limit: LIMIT,
				offset,
				type: typeFilter || undefined,
				status: statusFilter || undefined,
			}),
	});

	const list = query.data;
	const selected = list?.items.find((item) => item.id === selectedId) ?? null;
	const refresh = () => {
		void queryClient.invalidateQueries({ queryKey: ["feedback"] });
	};
	const handleDeleted = () => {
		setSelectedId(null);
		if (list && list.items.length === 1 && offset > 0) {
			setOffset(Math.max(0, offset - LIMIT));
		}
		refresh();
	};

	return (
		<>
			<PageHeader title="フィードバック" description="楽曲名・サビ位置の誤り報告と修正 (直近の報告から表示)" />

			<Panel
				title="報告一覧"
				action={
					<div className="flex flex-wrap items-center gap-2">
						<select
							className="select select-sm"
							aria-label="報告種別で絞り込み"
							value={typeFilter}
							onChange={(event) => {
								setTypeFilter(event.target.value as "" | FeedbackType);
								setOffset(0);
							}}
						>
							<option value="">すべての種別</option>
							<option value="title">楽曲名の誤り</option>
							<option value="chorus">サビ位置の誤り</option>
							<option value="other">その他</option>
						</select>
						<select
							className="select select-sm"
							aria-label="対応状態で絞り込み"
							value={statusFilter}
							onChange={(event) => {
								setStatusFilter(event.target.value as "" | FeedbackStatus);
								setOffset(0);
							}}
						>
							<option value="">すべての状態</option>
							<option value="open">未対応</option>
							<option value="resolved">対応済み</option>
						</select>
					</div>
				}
			>
				{query.isLoading ? (
					<Loading />
				) : query.error ? (
					<ErrorNotice error={query.error} />
				) : !list || list.items.length === 0 ? (
					<EmptyState title="フィードバックはありません" hint="クイズ終了メッセージから報告されるとここに表示されます" />
				) : (
					<>
						<div className="overflow-x-auto">
							<table className={TABLE_CLASS}>
								<thead>
									<tr>
										<th>日時</th>
										<th>種別</th>
										<th>状態</th>
										<th>問題</th>
										<th>曲名</th>
										<th>報告者</th>
										<th>詳細</th>
									</tr>
								</thead>
								<tbody>
									{list.items.map((item) => (
										<tr key={item.id} className="cursor-pointer" onClick={() => setSelectedId(item.id)}>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>{formatDateTime(item.created_at)}</td>
											<td>
												<Badge tone={item.type === "title" ? "blue" : "amber"}>{TYPE_LABEL[item.type]}</Badge>
											</td>
											<td>
												<Badge tone={item.status === "resolved" ? "green" : "slate"}>{STATUS_LABEL[item.status]}</Badge>
											</td>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/60`}>
												{item.question_number} / {item.question_total}
											</td>
											<td className="max-w-xs truncate text-xs text-base-content/70">{truncate(item.reported_title ?? "-", 60)}</td>
											<td className="font-mono text-xs text-base-content/60">
												{item.user_name} <span className="text-base-content/35">({item.user_id})</span>
											</td>
											<td className="max-w-sm truncate text-xs text-base-content/45">{truncate(item.message, 80)}</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<Pagination total={list.total} limit={LIMIT} offset={offset} onChange={setOffset} />
					</>
				)}
			</Panel>

			{selected !== null && (
				<FeedbackDetail
					key={`${selected.id}:${selected.title_override?.updated_at ?? ""}:${selected.chorus_override?.updated_at ?? ""}`}
					item={selected}
					onClose={() => setSelectedId(null)}
					onChanged={refresh}
					onDeleted={handleDeleted}
				/>
			)}
		</>
	);
}

function FeedbackDetail({
	item,
	onClose,
	onChanged,
	onDeleted,
}: {
	item: FeedbackItem;
	onClose: () => void;
	onChanged: () => void;
	onDeleted: () => void;
}) {
	const [title, setTitle] = useState(item.title_override?.title ?? item.reported_title ?? "");
	const [artist, setArtist] = useState(item.title_override?.artist ?? item.reported_author ?? "");
	const [startInput, setStartInput] = useState(formatSecondsInput(item.chorus_override?.start_time));
	const [endInput, setEndInput] = useState(formatSecondsInput(item.chorus_override?.end_time));
	const [formError, setFormError] = useState<string | null>(null);

	useEffect(() => {
		setFormError(null);
	}, [item.id]);

	const titleMutation = useMutation({
		mutationFn: () => api.fixFeedbackTitle(item.id, title.trim(), artist.trim() === "" ? null : artist.trim()),
		onSuccess: () => {
			setFormError(null);
			onChanged();
		},
	});
	const chorusMutation = useMutation({
		mutationFn: (payload: { start: number; end: number | null }) => api.fixFeedbackChorus(item.id, payload.start, payload.end),
		onSuccess: () => {
			setFormError(null);
			onChanged();
		},
	});
	const deleteTitleMutation = useMutation({
		mutationFn: () => api.deleteTitleOverride(item.video_id ?? ""),
		onSuccess: onChanged,
	});
	const deleteChorusMutation = useMutation({
		mutationFn: () => api.deleteChorusOverride(item.video_id ?? ""),
		onSuccess: onChanged,
	});
	const deleteFeedbackMutation = useMutation({
		mutationFn: () => api.deleteFeedback(item.id),
		onSuccess: () => {
			setFormError(null);
			onDeleted();
		},
	});

	const link = videoLink(item);
	const hasVideo = Boolean(item.video_id);
	const hasOverride = Boolean(item.title_override || item.chorus_override);

	const saveTitle = () => {
		setFormError(null);
		if (!item.video_id) {
			setFormError("動画IDがないため楽曲名を修正できません");
			return;
		}
		if (!title.trim()) {
			setFormError("正しい楽曲名を入力してください");
			return;
		}
		titleMutation.mutate();
	};

	const saveChorus = () => {
		setFormError(null);
		if (!item.video_id) {
			setFormError("動画IDがないためサビ位置を修正できません");
			return;
		}
		const start = parseTimeInput(startInput);
		if (start === null) {
			setFormError("サビ開始位置は秒数または mm:ss 形式で入力してください");
			return;
		}
		const end = endInput.trim() === "" ? null : parseTimeInput(endInput);
		if (endInput.trim() !== "" && end === null) {
			setFormError("サビ終了位置は秒数または mm:ss 形式で入力してください");
			return;
		}
		if (end !== null && end <= start) {
			setFormError("サビ終了位置は開始位置より後にしてください");
			return;
		}
		chorusMutation.mutate({ start, end });
	};

	const deleteFeedback = () => {
		setFormError(null);
		if (hasOverride) {
			return;
		}
		if (!window.confirm("このフィードバックを削除しますか？")) {
			return;
		}
		deleteFeedbackMutation.mutate();
	};

	return (
		<div className="modal modal-open modal-middle" role="dialog" aria-modal="true" aria-label="フィードバック詳細">
			<div className="modal-box max-h-[calc(100dvh-2rem)] max-w-3xl border border-base-300">
				<div className="flex items-start justify-between gap-4">
					<div className="min-w-0">
						<h2 className="font-display font-bold text-lg tracking-wide">フィードバック詳細</h2>
						<p className="mt-1 font-mono text-[11px] text-base-content/45">
							{formatDateTime(item.created_at)} ・ {item.id}
						</p>
					</div>
					<div className="flex flex-wrap items-center justify-end gap-2">
						{hasOverride && <span className="text-xs text-base-content/45">上書きを解除すると削除できます</span>}
						<button
							type="button"
							className="btn btn-ghost btn-sm text-error"
							disabled={hasOverride || deleteFeedbackMutation.isPending}
							title={hasOverride ? "先に上書きを解除してください" : undefined}
							onClick={deleteFeedback}
						>
							{deleteFeedbackMutation.isPending ? (
								<span className="loading loading-spinner loading-xs" />
							) : (
								<Trash2 className="size-4" />
							)}
							削除
						</button>
						<button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
							<X className="size-4" />
							閉じる
						</button>
					</div>
				</div>
				{deleteFeedbackMutation.error && (
					<div role="alert" className="alert alert-error alert-soft mt-3 py-2 text-xs">
						{errorMessage(deleteFeedbackMutation.error, "削除に失敗しました")}
					</div>
				)}

				<div className="mt-4 space-y-4">
					<div className="flex flex-wrap gap-2">
						<Badge tone={item.type === "title" ? "blue" : "amber"}>{TYPE_LABEL[item.type]}</Badge>
						<Badge tone={item.status === "resolved" ? "green" : "slate"}>{STATUS_LABEL[item.status]}</Badge>
						{item.resolved_by && <Badge tone="slate">対応: {item.resolved_by}</Badge>}
					</div>

					<div className="grid gap-2 rounded-box border border-base-300 bg-base-100/50 p-3 text-xs sm:grid-cols-2">
						<div>
							<span className="text-base-content/40">問題</span>
							<p className="font-mono">
								{item.question_number} / {item.question_total}
							</p>
						</div>
						<div>
							<span className="text-base-content/40">報告者</span>
							<p>
								{item.user_name} <span className="font-mono text-base-content/45">({item.user_id})</span>
							</p>
						</div>
						<div>
							<span className="text-base-content/40">サーバー / チャンネル</span>
							<p className="font-mono">
								{item.guild_id} / {item.channel_id ?? "-"}
							</p>
						</div>
						<div>
							<span className="text-base-content/40">ソース / 動画ID</span>
							<p className="font-mono">
								{item.source_name ?? "-"} / {item.video_id ?? "-"}
							</p>
						</div>
						<div className="sm:col-span-2">
							<span className="text-base-content/40">報告された曲名</span>
							<p>
								{item.reported_title ?? "-"}
								{item.reported_author ? ` - ${item.reported_author}` : ""}
							</p>
						</div>
						{(link || item.query) && (
							<div className="flex flex-wrap gap-3 sm:col-span-2">
								{link && (
									<a href={link} target="_blank" rel="noreferrer" className="link link-primary inline-flex items-center gap-1 text-xs">
										動画を開く <ExternalLink className="size-3" />
									</a>
								)}
								{item.query && (
									<a href={item.query} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-xs text-base-content/60">
										プレイリストを開く <ExternalLink className="size-3" />
									</a>
								)}
							</div>
						)}
					</div>

					<div>
						<p className="mb-1 text-xs text-base-content/40">報告内容</p>
						<pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-box border border-base-300 bg-base-100 p-3 font-mono text-xs text-base-content/80">
							{item.message}
						</pre>
					</div>

					{formError && (
						<div role="alert" className="alert alert-error alert-soft py-2 text-xs">
							{formError}
						</div>
					)}

					{!hasVideo ? (
						<div className="alert alert-warning alert-soft text-xs">
							この報告には動画IDがないため、楽曲名・サビ位置の自動修正はできません。
						</div>
					) : (
						<div className="space-y-4">
							<div className="rounded-box border border-base-300 p-3">
								<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
									<h3 className="font-display font-bold text-sm">楽曲名の上書き</h3>
									{item.title_override ? (
										<Badge tone="green">上書き済み</Badge>
									) : (
										<Badge tone="slate">未設定</Badge>
									)}
								</div>
								{item.title_override && (
									<p className="mb-2 text-xs text-base-content/55">
										現在: {item.title_override.title}
										{item.title_override.artist ? ` - ${item.title_override.artist}` : ""}
										{item.title_override.updated_by ? ` (${item.title_override.updated_by})` : ""}
									</p>
								)}
								<div className="grid gap-2 sm:grid-cols-2">
									<label className="form-control">
										<span className="label-text text-xs text-base-content/50">正しい楽曲名</span>
										<input
											className="input input-sm input-bordered w-full"
											value={title}
											maxLength={500}
											onChange={(event) => setTitle(event.target.value)}
										/>
									</label>
									<label className="form-control">
										<span className="label-text text-xs text-base-content/50">正しいアーティスト名 (任意)</span>
										<input
											className="input input-sm input-bordered w-full"
											value={artist}
											maxLength={500}
											onChange={(event) => setArtist(event.target.value)}
										/>
									</label>
								</div>
								<div className="mt-2 flex flex-wrap items-center gap-2">
									<button type="button" className="btn btn-primary btn-sm" disabled={titleMutation.isPending} onClick={saveTitle}>
										{titleMutation.isPending && <span className="loading loading-spinner loading-xs" />}
										楽曲名を保存
									</button>
									{item.title_override && (
										<button
											type="button"
											className="btn btn-ghost btn-sm text-error"
											disabled={deleteTitleMutation.isPending}
											onClick={() => deleteTitleMutation.mutate()}
										>
											上書きを解除
										</button>
									)}
									{titleMutation.isSuccess && <span className="text-xs text-success">保存しました</span>}
									{titleMutation.error && <span className="text-xs text-error">{errorMessage(titleMutation.error)}</span>}
									{deleteTitleMutation.error && <span className="text-xs text-error">{errorMessage(deleteTitleMutation.error)}</span>}
								</div>
							</div>

							<div className="rounded-box border border-base-300 p-3">
								<div className="mb-2 flex flex-wrap items-center justify-between gap-2">
									<h3 className="font-display font-bold text-sm">サビ位置の上書き</h3>
									{item.chorus_override ? (
										<Badge tone="green">上書き済み</Badge>
									) : (
										<Badge tone="slate">未設定</Badge>
									)}
								</div>
								{item.chorus_override && (
									<p className="mb-2 text-xs text-base-content/55">
										現在: {formatChorusRange(item.chorus_override.start_time, item.chorus_override.end_time)}
										{item.chorus_override.updated_by ? ` (${item.chorus_override.updated_by})` : ""}
									</p>
								)}
								<div className="grid gap-2 sm:grid-cols-2">
									<label className="form-control">
										<span className="label-text text-xs text-base-content/50">サビ開始位置 (秒 または mm:ss)</span>
										<input
											className="input input-sm input-bordered w-full"
											placeholder="例: 83.5 または 1:23"
											value={startInput}
											onChange={(event) => setStartInput(event.target.value)}
										/>
									</label>
									<label className="form-control">
										<span className="label-text text-xs text-base-content/50">サビ終了位置 (任意)</span>
										<input
											className="input input-sm input-bordered w-full"
											placeholder="例: 120 または 2:00"
											value={endInput}
											onChange={(event) => setEndInput(event.target.value)}
										/>
									</label>
								</div>
								<div className="mt-2 flex flex-wrap items-center gap-2">
									<button
										type="button"
										className="btn btn-primary btn-sm"
										disabled={chorusMutation.isPending}
										onClick={saveChorus}
									>
										{chorusMutation.isPending && <span className="loading loading-spinner loading-xs" />}
										サビ位置を保存
									</button>
									{item.chorus_override && (
										<button
											type="button"
											className="btn btn-ghost btn-sm text-error"
											disabled={deleteChorusMutation.isPending}
											onClick={() => deleteChorusMutation.mutate()}
										>
											上書きを解除
										</button>
									)}
									{chorusMutation.isSuccess && <span className="text-xs text-success">保存しました</span>}
									{chorusMutation.error && <span className="text-xs text-error">{errorMessage(chorusMutation.error)}</span>}
									{deleteChorusMutation.error && <span className="text-xs text-error">{errorMessage(deleteChorusMutation.error)}</span>}
								</div>
							</div>
						</div>
					)}
				</div>
			</div>
			<button type="button" className="modal-backdrop" aria-label="閉じる" onClick={onClose}>
				close
			</button>
		</div>
	);
}
