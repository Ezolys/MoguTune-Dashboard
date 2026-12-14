import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Music2, Search } from "lucide-react";
import { useState } from "react";

import { api } from "../api";
import { Badge, EmptyState, ErrorNotice, Loading, MONO_CELL, PageHeader, Pagination, Panel, TABLE_CLASS } from "../components/ui";
import { formatDateTime } from "../format";
import type { AnalysisDetail, AnalysisJob } from "../types";

const LIMIT = 25;

const SECTION_LABELS: Record<string, string> = {
	intro: "イントロ",
	verse: "Aメロ",
	"pre-chorus": "Bメロ",
	chorus: "サビ",
	"post-chorus": "サビ後",
	bridge: "ブリッジ",
	interlude: "間奏",
	outro: "アウトロ",
	silence: "無音",
};

const SECTION_COLORS: Record<string, string> = {
	intro: "bg-base-content/20",
	verse: "bg-info/45",
	"pre-chorus": "bg-info/70",
	chorus: "bg-primary",
	"post-chorus": "bg-primary/60",
	bridge: "bg-warning/70",
	interlude: "bg-base-content/25",
	outro: "bg-base-content/15",
	silence: "bg-base-content/10",
};

function sectionLabel(label: string): string {
	return SECTION_LABELS[label] ?? label;
}

function sectionColor(label: string): string {
	return SECTION_COLORS[label] ?? "bg-base-content/30";
}

function formatSeconds(value: number | null | undefined): string {
	if (value === null || value === undefined || !Number.isFinite(value)) {
		return "-";
	}
	const total = Math.max(0, Math.floor(value));
	const minutes = Math.floor(total / 60);
	const seconds = total % 60;
	return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatDuration(value: number | null | undefined): string {
	if (value === null || value === undefined || !Number.isFinite(value)) {
		return "-";
	}
	const total = Math.max(0, Math.round(value));
	if (total < 60) {
		return `${total}秒`;
	}
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function formatEpoch(value: number | null | undefined): string {
	if (value === null || value === undefined) {
		return "-";
	}
	return formatDateTime(new Date(value * 1000).toISOString());
}

function sourceUrl(videoId: string, url: string | null | undefined): string {
	return url !== null && url !== undefined && url !== "" ? url : `https://www.youtube.com/watch?v=${videoId}`;
}

const JOB_STATUS: Record<AnalysisJob["status"], { label: string; tone: "blue" | "amber" | "red" }> = {
	running: { label: "解析中", tone: "blue" },
	queued: { label: "待機中", tone: "amber" },
	error: { label: "失敗", tone: "red" },
};

function jobElapsed(job: AnalysisJob): string {
	if (job.status === "running") {
		return job.started_at ? formatSeconds(Date.now() / 1000 - job.started_at) : "-";
	}
	if (job.status === "queued") {
		return job.queued_at ? formatSeconds(Date.now() / 1000 - job.queued_at) : "-";
	}
	const start = job.started_at ?? job.queued_at;
	if (start && job.finished_at) {
		return formatSeconds(job.finished_at - start);
	}
	return "-";
}

export function Analysis() {
	const [offset, setOffset] = useState(0);
	const [searchInput, setSearchInput] = useState("");
	const [search, setSearch] = useState("");
	const [selectedId, setSelectedId] = useState<string | null>(null);
	const [url, setUrl] = useState("");
	const [notice, setNotice] = useState<string | null>(null);
	const [queueError, setQueueError] = useState<string | null>(null);
	const queryClient = useQueryClient();

	const listQuery = useQuery({
		queryKey: ["analysis", "list", search, offset],
		queryFn: () => api.analysisList({ q: search || undefined, limit: LIMIT, offset }),
		refetchInterval: 15_000,
	});
	const detailQuery = useQuery({
		queryKey: ["analysis", "detail", selectedId],
		queryFn: () => api.analysisDetail(selectedId as string),
		enabled: selectedId !== null,
	});
	const jobsQuery = useQuery({
		queryKey: ["analysis", "jobs"],
		queryFn: () => api.analysisJobs(),
		refetchInterval: 5_000,
	});
	const queueMutation = useMutation({
		mutationFn: () => api.analysisQueue(url.trim()),
		onSuccess: (data) => {
			setNotice(`解析を追加しました: ${data.queued}曲（スキップ: ${data.skipped}曲）`);
			setQueueError(null);
			setUrl("");
			void queryClient.invalidateQueries({ queryKey: ["analysis", "list"] });
			void queryClient.invalidateQueries({ queryKey: ["analysis", "jobs"] });
		},
		onError: (error) => {
			setQueueError(error instanceof Error ? error.message : String(error));
			setNotice(null);
		},
	});

	const items = listQuery.data?.items ?? [];
	const detail = detailQuery.data;

	return (
		<>
			<PageHeader title="サビ解析" description="解析済みの楽曲一覧と、任意の楽曲・プレイリストの手動解析" />

			<Panel title="手動解析" className="mb-4">
				<form
					className="flex flex-wrap items-center gap-2"
					onSubmit={(event) => {
						event.preventDefault();
						if (!url.trim() || queueMutation.isPending) {
							return;
						}
						setNotice(null);
						setQueueError(null);
						queueMutation.mutate();
					}}
				>
					<label className="input input-sm w-full sm:w-96">
						<Music2 className="size-3.5 opacity-50" />
						<input
							placeholder="YouTube の楽曲 / プレイリスト URL"
							value={url}
							onChange={(event) => setUrl(event.target.value)}
						/>
					</label>
					<button type="submit" className="btn btn-sm btn-primary" disabled={queueMutation.isPending || !url.trim()}>
						{queueMutation.isPending ? "追加中..." : "解析を実行"}
					</button>
					<span className="text-xs text-base-content/40">1曲ずつ順に解析されます。しばらく時間がかかる場合があります。</span>
				</form>
				{notice && <div className="alert alert-success alert-soft mt-3 text-sm">{notice}</div>}
				{queueError && (
					<div className="alert alert-error alert-soft mt-3 text-sm" role="alert">
						{queueError}
					</div>
				)}
			</Panel>

			<Panel
				title="解析キュー"
				className="mb-4"
				action={
					<div className="flex items-center gap-1.5">
						<Badge tone={(jobsQuery.data?.running ?? 0) > 0 ? "blue" : "slate"}>解析中 {jobsQuery.data?.running ?? 0}</Badge>
						<Badge tone="amber">待機 {jobsQuery.data?.queued ?? 0}</Badge>
						{(jobsQuery.data?.error ?? 0) > 0 && <Badge tone="red">失敗 {jobsQuery.data?.error}</Badge>}
					</div>
				}
			>
				{jobsQuery.isLoading ? (
					<Loading />
				) : jobsQuery.error ? (
					<ErrorNotice error={jobsQuery.error} />
				) : (jobsQuery.data?.items.length ?? 0) === 0 ? (
					<EmptyState title="キューは空です" hint="上のフォームから楽曲・プレイリストを追加できます" />
				) : (
					<div className="overflow-x-auto">
						<table className={TABLE_CLASS}>
							<thead>
								<tr>
									<th>曲名</th>
									<th>状態</th>
									<th>経過</th>
									<th>試行</th>
									<th>サーバー</th>
									<th />
								</tr>
							</thead>
							<tbody>
								{jobsQuery.data?.items.map((job) => {
									const retrying = job.status === "queued" && job.attempts > 0;
									return (
										<tr key={job.video_id}>
											<td className="max-w-96">
												<p className="truncate font-bold">{job.title ?? job.video_id}</p>
												{job.error ? (
													<p className="truncate text-xs text-error/80" title={job.error}>
														{job.error}
													</p>
												) : (
													<p className="text-xs text-base-content/40">{job.title ? job.video_id : (job.author ?? "初回解析")}</p>
												)}
											</td>
											<td>
												<Badge tone={retrying ? "amber" : JOB_STATUS[job.status].tone}>{retrying ? "再試行待ち" : JOB_STATUS[job.status].label}</Badge>
											</td>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>
												{retrying && job.retry_at ? `再試行まで ${formatSeconds(job.retry_at - Date.now() / 1000)}` : jobElapsed(job)}
											</td>
											<td className={`${MONO_CELL} text-base-content/50`}>{job.attempts}</td>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>{job.locked_by ?? "-"}</td>
											<td className="text-right">
												<a
													className="btn btn-ghost btn-xs"
													href={sourceUrl(job.video_id, job.url)}
													target="_blank"
													rel="noreferrer"
													aria-label="元のページを開く"
												>
													<ExternalLink className="size-3.5" />
												</a>
											</td>
										</tr>
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</Panel>

			<Panel
				title="解析済み楽曲"
				action={
					<label className="input input-sm w-52">
						<Search className="size-3.5 opacity-50" />
						<input
							placeholder="曲名 / 動画ID (Enter)"
							value={searchInput}
							onChange={(event) => setSearchInput(event.target.value)}
							onKeyDown={(event) => {
								if (event.key === "Enter") {
									setSearch(searchInput);
									setOffset(0);
								}
							}}
						/>
					</label>
				}
			>
				{listQuery.isLoading ? (
					<Loading />
				) : listQuery.error ? (
					<ErrorNotice error={listQuery.error} />
				) : items.length === 0 ? (
					<EmptyState title="解析済みの楽曲がありません" hint="上のフォームから楽曲またはプレイリストを解析できます" />
				) : (
					<>
						<div className="overflow-x-auto">
							<table className={TABLE_CLASS}>
								<thead>
									<tr>
										<th>曲名</th>
										<th>長さ</th>
										<th>解析時間</th>
										<th>サビ</th>
										<th>解析日時</th>
										<th>サーバー</th>
										<th />
									</tr>
								</thead>
								<tbody>
									{items.map((item) => (
										<tr key={item.video_id} className="cursor-pointer" onClick={() => setSelectedId(item.video_id)}>
											<td className="max-w-96">
												<p className="truncate font-bold">{item.title ?? "(曲名未取得)"}</p>
												<p className="flex items-center gap-1.5 text-xs text-base-content/40">
													<span className="truncate">{item.author ?? item.video_id}</span>
													{item.platform === "soundcloud" && <Badge tone="slate">SoundCloud</Badge>}
												</p>
											</td>
											<td className={`${MONO_CELL} whitespace-nowrap`}>{formatSeconds(item.duration)}</td>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/60`}>{formatDuration(item.elapsed_seconds)}</td>
											<td>
												<Badge tone="blue">{item.chorus_count} 箇所</Badge>
											</td>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>{formatEpoch(item.analyzed_at)}</td>
											<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>{item.analyzed_by ?? "-"}</td>
											<td className="text-right">
												<a
													className="btn btn-ghost btn-xs"
													href={sourceUrl(item.video_id, item.url)}
													target="_blank"
													rel="noreferrer"
													onClick={(event) => event.stopPropagation()}
													aria-label="元のページを開く"
												>
													<ExternalLink className="size-3.5" />
												</a>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
						<Pagination total={listQuery.data?.total ?? 0} limit={LIMIT} offset={offset} onChange={setOffset} />
					</>
				)}
			</Panel>

			{selectedId !== null && (
				<div className="modal modal-open">
					<div className="modal-box max-w-3xl">
						<button
							type="button"
							className="btn btn-circle btn-ghost btn-sm absolute top-3 right-3"
							onClick={() => setSelectedId(null)}
							aria-label="閉じる"
						>
							✕
						</button>
						{detailQuery.isLoading ? (
							<Loading />
						) : detailQuery.error ? (
							<ErrorNotice error={detailQuery.error} />
						) : detail ? (
							<AnalysisDetailView detail={detail} />
						) : null}
					</div>
					<button type="button" className="modal-backdrop" onClick={() => setSelectedId(null)} aria-label="閉じる" />
				</div>
			)}
		</>
	);
}

function AnalysisDetailView({ detail }: { detail: AnalysisDetail }) {
	const lastSection = detail.sections[detail.sections.length - 1];
	const total = detail.duration ?? lastSection?.end ?? 0;

	return (
		<div>
			<h3 className="font-display text-lg font-bold">{detail.title ?? "(曲名未取得)"}</h3>
			<p className="mt-0.5 text-sm text-base-content/50">{detail.author ?? detail.video_id}</p>
			<div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-base-content/50">
				<span>長さ: {formatSeconds(detail.duration)}</span>
				<span>解析時間: {formatDuration(detail.elapsed_seconds)}</span>
				<span>サビ: {detail.chorus.length} 箇所</span>
				<span>解析日時: {formatEpoch(detail.analyzed_at)}</span>
				<span>解析: {detail.analyzed_by ?? "-"}</span>
				{detail.platform === "soundcloud" && <Badge tone="slate">SoundCloud</Badge>}
				<a className="link link-primary" href={sourceUrl(detail.video_id, detail.url)} target="_blank" rel="noreferrer">
					元のページを開く
				</a>
			</div>

			<div className="mt-5">
				<p className="mb-1 font-mono text-[10px] tracking-[0.2em] text-base-content/40 uppercase">Sections</p>
				<div className="flex h-3 w-full overflow-hidden rounded-full bg-base-300">
					{detail.sections.map((section) => {
						const width = total > 0 ? ((section.end - section.start) / total) * 100 : 0;
						return (
							<span
								key={`${section.index}-${section.start}`}
								className={`h-full ${sectionColor(section.label)}`}
								style={{ width: `${Math.max(0, width)}%` }}
								title={`${sectionLabel(section.label)} ${formatSeconds(section.start)}〜${formatSeconds(section.end)}`}
							/>
						);
					})}
				</div>
				<div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-base-content/50">
					{Array.from(new Set(detail.sections.map((section) => section.label))).map((label) => (
						<span key={label} className="inline-flex items-center gap-1.5">
							<span className={`inline-block size-2 rounded-full ${sectionColor(label)}`} />
							{sectionLabel(label)}
						</span>
					))}
				</div>
			</div>

			<div className="mt-5">
				<p className="mb-1 font-mono text-[10px] tracking-[0.2em] text-base-content/40 uppercase">Chorus</p>
				{detail.chorus.length === 0 ? (
					<p className="text-sm text-base-content/50">サビ区間は検出されませんでした</p>
				) : (
					<ul className="space-y-1 text-sm">
						{detail.chorus.map((chorus, index) => (
							<li key={`${chorus.start}-${index}`} className="flex items-center gap-2">
								<Badge tone="blue">サビ {index + 1}</Badge>
								<span className={MONO_CELL}>
									{formatSeconds(chorus.start)} 〜 {formatSeconds(chorus.end)}
								</span>
								<span className="text-xs text-base-content/40">({formatSeconds(chorus.end - chorus.start)})</span>
							</li>
						))}
					</ul>
				)}
			</div>

			<div className="mt-5">
				<p className="mb-1 font-mono text-[10px] tracking-[0.2em] text-base-content/40 uppercase">Timeline</p>
				<div className="max-h-52 space-y-1 overflow-y-auto pr-1 text-sm">
					{detail.sections.map((section) => (
						<div key={`${section.index}-${section.start}`} className="flex items-center gap-2">
							<span className={`inline-block size-2 rounded-full ${sectionColor(section.label)}`} />
							<span className="w-20 shrink-0">{sectionLabel(section.label)}</span>
							<span className={`${MONO_CELL} text-base-content/60`}>
								{formatSeconds(section.start)} 〜 {formatSeconds(section.end)}
							</span>
						</div>
					))}
				</div>
			</div>
		</div>
	);
}
