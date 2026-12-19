import { ChevronLeft, ChevronRight, TriangleAlert, X } from "lucide-react";
import { type ReactNode, useEffect } from "react";

export type Tone = "slate" | "blue" | "green" | "amber" | "red";

const TAG_TONE: Record<Tone, string> = {
	slate: "text-fg-2",
	blue: "text-primary",
	green: "text-success",
	amber: "text-warning",
	red: "text-error",
};

const LED_TONE: Record<Tone, string> = {
	slate: "bg-fg-3",
	blue: "bg-primary",
	green: "bg-success",
	amber: "bg-warning",
	red: "bg-error",
};

const STAT_TONE: Record<Tone, string> = {
	slate: "text-fg",
	blue: "text-primary",
	green: "text-success",
	amber: "text-warning",
	red: "text-error",
};

/** 分類用の静かなタグ (状態や件数には使わない) */
export function Badge({ tone = "slate", children, className = "" }: { tone?: Tone; children: ReactNode; className?: string }) {
	return (
		<span
			className={`inline-flex items-center whitespace-nowrap rounded-md border border-line bg-base-300/50 px-1.5 py-0.5 text-xs leading-none ${TAG_TONE[tone]} ${className}`}
		>
			{children}
		</span>
	);
}

export function Led({ tone = "slate", blink = false }: { tone?: Tone; blink?: boolean }) {
	return <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${LED_TONE[tone]} ${blink ? "led-blink" : ""}`} />;
}

/** LED + 短い文字の状態表示 */
export function Status({
	tone = "slate",
	blink = false,
	children,
	className = "",
}: {
	tone?: Tone;
	blink?: boolean;
	children: ReactNode;
	className?: string;
}) {
	return (
		<span className={`inline-flex items-center gap-2 whitespace-nowrap ${className}`}>
			<Led tone={tone} blink={blink} />
			{children}
		</span>
	);
}

/** 再生中を示すイコライザーバー */
export function EqualizerBars({ className = "" }: { className?: string }) {
	return (
		<span aria-hidden className={`flex h-2.5 w-[18px] shrink-0 items-end gap-[2px] ${className}`}>
			{[0, 1, 2, 3].map((index) => (
				<span key={index} className="eq-bar h-full w-[3px] bg-primary" style={{ animationDelay: `${index * 0.18}s` }} />
			))}
		</span>
	);
}

/** 問題数ぶんのセグメント LED メーター (現在の問題位置だけをアクセントで点滅させる) */
export function SegmentMeter({ total, current, className = "" }: { total: number; current: number; className?: string }) {
	const count = Math.max(0, Math.min(total, 50));
	if (count === 0) {
		return null;
	}
	return (
		<div
			role="img"
			aria-label={`問題 ${current} / ${total}`}
			className={`flex items-center gap-[3px] overflow-hidden ${className}`}
		>
			{Array.from({ length: count }, (_, index) => {
				const position = index + 1;
				const style = position < current ? "bg-fg-3/70" : position === current ? "led-blink bg-primary" : "bg-base-300";
				return <span key={position} className={`h-1.5 min-w-0 flex-1 rounded-[2px] ${style}`} />;
			})}
		</div>
	);
}

export function Panel({
	title,
	action,
	children,
	className = "",
	bodyClassName = "",
}: {
	title?: ReactNode;
	action?: ReactNode;
	children: ReactNode;
	className?: string;
	bodyClassName?: string;
}) {
	return (
		<section className={`overflow-hidden rounded-xl border border-line bg-base-200 ${className}`}>
			{(title || action) && (
				<header className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-5 py-3">
					{title && <h2 className="text-sm font-bold text-fg">{title}</h2>}
					{action}
				</header>
			)}
			<div className={`p-5 ${bodyClassName}`}>{children}</div>
		</section>
	);
}

export function StatCard({ label, value, sub, tone = "slate" }: { label: string; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
	return (
		<div className="rounded-xl border border-line bg-base-200 px-5 py-4">
			<p className="text-xs text-fg-3">{label}</p>
			<p className={`mt-2 text-3xl leading-none font-bold tabular-nums ${STAT_TONE[tone]}`}>{value}</p>
			{sub !== undefined && <p className="mt-2 text-xs text-fg-2">{sub}</p>}
		</div>
	);
}

export function PageHeader({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
	return (
		<div className="mb-6 flex flex-wrap items-end justify-between gap-4">
			<div className="min-w-0">
				<h1 className="text-3xl leading-tight font-bold text-fg">{title}</h1>
				{description !== undefined && <p className="mt-1.5 text-sm text-fg-2">{description}</p>}
			</div>
			{action}
		</div>
	);
}

export function Loading() {
	return (
		<div className="space-y-4" aria-busy="true" aria-live="polite">
			<div className="skeleton h-24 w-full rounded-xl bg-base-300" />
			<div className="skeleton h-64 w-full rounded-xl bg-base-300" />
		</div>
	);
}

export function ErrorNotice({ error }: { error: unknown }) {
	const message = error instanceof Error ? error.message : String(error);
	return (
		<div role="alert" className="alert alert-error alert-soft mb-4 text-sm">
			<TriangleAlert className="size-4" />
			<span>読み込みに失敗しました: {message}</span>
		</div>
	);
}

export function EmptyState({ title = "データがありません", hint }: { title?: string; hint?: string }) {
	return (
		<div className="flex flex-col items-center gap-1.5 py-12 text-center">
			<p className="text-sm font-bold text-fg-2">{title}</p>
			{hint && <p className="text-xs text-fg-3">{hint}</p>}
		</div>
	);
}

export function Pagination({
	total,
	limit,
	offset,
	onChange,
}: {
	total: number;
	limit: number;
	offset: number;
	onChange: (offset: number) => void;
}) {
	if (total <= limit) {
		return null;
	}
	const page = Math.floor(offset / limit) + 1;
	const pages = Math.ceil(total / limit);
	return (
		<div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-fg-3">
			<span className="font-mono tabular-nums">
				{offset + 1}–{Math.min(offset + limit, total)} / {total.toLocaleString("ja-JP")} 件
			</span>
			<div className="flex items-center gap-3">
				<span className="font-mono tabular-nums">
					{page} / {pages}
				</span>
				<div className="join">
					<button
						type="button"
						className="btn btn-sm join-item"
						aria-label="前のページ"
						disabled={offset === 0}
						onClick={() => onChange(Math.max(0, offset - limit))}
					>
						<ChevronLeft className="size-4" />
					</button>
					<button
						type="button"
						className="btn btn-sm join-item"
						aria-label="次のページ"
						disabled={offset + limit >= total}
						onClick={() => onChange(offset + limit)}
					>
						<ChevronRight className="size-4" />
					</button>
				</div>
			</div>
		</div>
	);
}

export function Modal({
	label,
	title,
	meta,
	actions,
	onClose,
	children,
}: {
	label: string;
	title?: ReactNode;
	meta?: ReactNode;
	actions?: ReactNode;
	onClose: () => void;
	children: ReactNode;
}) {
	useEffect(() => {
		const onKeyDown = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				onClose();
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [onClose]);

	return (
		<div className="modal modal-open modal-middle" role="dialog" aria-modal="true" aria-label={label}>
			<div className="modal-box max-h-[calc(100dvh-2rem)] max-w-3xl rounded-xl border border-line bg-base-200 p-6">
				<div className="flex items-start justify-between gap-4">
					<div className="min-w-0">
						{title && <h2 className="text-lg font-bold text-fg">{title}</h2>}
						{meta && <p className="mt-1 font-mono text-xs text-fg-3">{meta}</p>}
					</div>
					<div className="flex shrink-0 items-center gap-2">
						{actions}
						<button type="button" className="btn btn-ghost btn-sm btn-square" onClick={onClose} aria-label="閉じる">
							<X className="size-4" />
						</button>
					</div>
				</div>
				{children}
			</div>
			<button type="button" className="modal-backdrop" onClick={onClose} aria-label="閉じる">
				close
			</button>
		</div>
	);
}

export const TABLE_CLASS = "table table-sm w-full";
export const MONO_CELL = "font-mono text-xs tabular-nums";
