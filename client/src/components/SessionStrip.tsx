import { EqualizerBars, Led, SegmentMeter } from "./ui";
import { formatRelative, truncate } from "../format";
import type { ActiveSession, QuizPhase } from "../types";

const PHASE_LABELS: Record<QuizPhase, string> = {
	preparing: "準備中",
	playing: "再生中",
	answering: "解答受付中",
};

const PHASE_CLASS: Record<QuizPhase, string> = {
	preparing: "text-fg-3",
	playing: "text-fg-2",
	answering: "text-primary",
};

/** 実行中クイズをミキサーのチャンネルに見立てたストリップ */
export function SessionStrip({ session }: { session: ActiveSession }) {
	const playing = session.phase !== "preparing";
	return (
		<article className="rounded-lg border border-line bg-base-100/60 px-4 py-3">
			<div className="flex min-w-0 items-center gap-2.5">
				{playing ? <EqualizerBars /> : <Led tone="slate" blink />}
				<span className="min-w-0 truncate text-sm font-bold text-fg">{session.guild_name ?? session.guild_id}</span>
				<span className="hidden min-w-0 truncate text-xs text-fg-3 sm:inline">
					{session.voice_channel_name ?? session.channel_id}
				</span>
				<span className={`ml-auto shrink-0 text-xs ${PHASE_CLASS[session.phase]}`}>{PHASE_LABELS[session.phase]}</span>
			</div>
			<SegmentMeter total={session.question_total} current={session.question_index} className="mt-2.5" />
			<div className="mt-2 flex min-w-0 items-center gap-x-3 text-xs text-fg-3">
				<span className="shrink-0 font-mono tabular-nums">
					{session.question_index} / {session.question_total || "-"} 問
				</span>
				<span className="shrink-0">参加 {session.participants} 人</span>
				<span className="shrink-0">開始 {formatRelative(session.started_at)}</span>
				<span className="min-w-0 flex-1 truncate text-right font-mono" title={session.query}>
					{truncate(session.query, 70)}
				</span>
			</div>
		</article>
	);
}
