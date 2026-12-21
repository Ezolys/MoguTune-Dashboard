export interface LavalinkNode {
	id: string;
	connected: boolean;
	connecting: boolean;
	players: number | null;
	playing_players: number | null;
}

export type QuizPhase = "preparing" | "answering" | "playing";

export interface ActiveSession {
	guild_id: string;
	guild_name: string | null;
	channel_id: string;
	voice_channel_name: string | null;
	owner_id: string | null;
	query: string;
	question_index: number;
	question_total: number;
	participants: number;
	phase: QuizPhase;
	started_at: string | null;
}

export interface BotStatus {
	version: string;
	commit: string;
	latency_ms: number;
	guild_count: number;
	user_count: number;
	active_sessions: ActiveSession[];
	lavalink: LavalinkNode[];
	started_at: string;
	updated_at: string;
}

export interface StatusResponse {
	online: boolean;
	status: BotStatus | null;
}

export interface Guild {
	guild_id: string;
	name: string;
	member_count: number;
	icon_url: string | null;
	joined_at: string | null;
	updated_at: string;
}

export interface DailyPoint {
	date: string;
	count: number;
	errors?: number;
	participants?: number;
}

export interface CommandSummary {
	total: number;
	errors: number;
	success_rate: number;
	by_command: { command: string; count: number; errors: number }[];
	by_day: DailyPoint[];
	by_guild: { guild_id: string; guild_name: string | null; count: number }[];
}

export interface CommandLog {
	command: string;
	ok: boolean;
	guild_id: string | null;
	guild_name: string | null;
	channel_id: string | null;
	user_id: string | null;
	options: string[];
	error_type: string | null;
	error_code: string | null;
	created_at: string;
}

export interface CommandLogsResponse {
	items: CommandLog[];
	total: number;
}

export interface QuizHistoryItem {
	guild_id: string;
	guild_name: string | null;
	channel_id: string | null;
	voice_channel_name: string | null;
	owner_id: string | null;
	query: string;
	question_total: number;
	completed_questions: number;
	participants: string[];
	correct_counts: Record<string, number>;
	started_at: string | null;
	ended_at: string;
}

export interface QuizHistoryResponse {
	items: QuizHistoryItem[];
	total: number;
}

export interface QuizSummary {
	total: number;
	completed: number;
	participants: number;
	by_day: DailyPoint[];
}

export interface ActiveQuizResponse {
	sessions: ActiveSession[];
	updated_at: string | null;
}

export interface ErrorSignature {
	_id: string;
	count: number;
	source: string;
	description: string;
	error_code: string;
	last_seen: string;
}

export interface ErrorSummary {
	total: number;
	last_24h: number;
	by_day: DailyPoint[];
	by_source: { source: string; count: number }[];
	signatures: ErrorSignature[];
}

export interface ErrorItem {
	error_code: string;
	source: string;
	description: string;
	traceback_hash: string;
	guild_id: string | null;
	user_id: string | null;
	command: string | null;
	created_at: string;
}

export interface ErrorDetail extends ErrorItem {
	traceback: string;
}

export interface ErrorsResponse {
	items: ErrorItem[];
	total: number;
}

export interface MaintenanceState {
	enabled: boolean;
	message: string | null;
	updated_by: string | null;
	updated_at: string | null;
}

export interface AnalysisListItem {
	video_id: string;
	title: string | null;
	author: string | null;
	duration: number | null;
	analyzed_at: number | null;
	elapsed_seconds: number | null;
	url: string | null;
	platform: string | null;
	analyzed_by: string | null;
	chorus_count: number;
}

export interface AnalysisListResponse {
	items: AnalysisListItem[];
	total: number;
}

export interface AnalysisSection {
	index: number;
	start: number;
	end: number;
	label: string;
}

export interface AnalysisChorus {
	start: number;
	end: number;
}

export interface AnalysisDetail {
	video_id: string;
	title: string | null;
	author: string | null;
	duration: number | null;
	analyzed_at: number | null;
	elapsed_seconds: number | null;
	url: string | null;
	platform: string | null;
	analyzed_by: string | null;
	sections: AnalysisSection[];
	chorus: AnalysisChorus[];
}

export interface AnalysisQueueResponse {
	queued: number;
	skipped: number;
	video_ids: string[];
}

export type AnalysisJobStatus = "queued" | "running" | "error";

export interface AnalysisJob {
	video_id: string;
	url: string;
	status: AnalysisJobStatus;
	queued_at: number | null;
	retry_at: number | null;
	started_at: number | null;
	finished_at: number | null;
	locked_by: string | null;
	attempts: number;
	error: string | null;
	title: string | null;
	author: string | null;
}

export interface AnalysisQueueStatus {
	queued: number;
	running: number;
	error: number;
	updated_at: number;
	items: AnalysisJob[];
}

export type FeedbackType = "title" | "chorus" | "other";
export type FeedbackStatus = "open" | "resolved";

export interface TitleOverride {
	title: string;
	artist: string | null;
	updated_at: string | null;
	updated_by: string | null;
}

export interface ChorusOverride {
	start_time: number;
	end_time: number | null;
	updated_at: string | null;
	updated_by: string | null;
}

export interface FeedbackItem {
	id: string;
	type: FeedbackType;
	status: FeedbackStatus;
	guild_id: string;
	channel_id: string | null;
	user_id: string;
	user_name: string;
	query: string | null;
	question_number: number;
	question_total: number;
	video_id: string | null;
	uri: string | null;
	source_name: string | null;
	reported_title: string | null;
	reported_author: string | null;
	message: string;
	created_at: string;
	resolved_at?: string | null;
	resolved_by?: string | null;
	title_override: TitleOverride | null;
	chorus_override: ChorusOverride | null;
}

export interface FeedbackResponse {
	items: FeedbackItem[];
	total: number;
}

export interface GuildQuizStat {
	guild_id: string;
	guild_name: string | null;
	quizzes: number;
	completed: number;
	questions: number;
	participants: number;
	last_ended_at: string | null;
}

export interface GuildQuizStatsResponse {
	items: GuildQuizStat[];
	total: number;
}

export interface PlaylistStat {
	key: string;
	name: string;
	kind: string;
	source: string | null;
	track_total: number;
	quizzes: number;
	completed: number;
	questions: number;
	participants: number;
	last_used_at: string | null;
}

export interface PlaylistStatsResponse {
	items: PlaylistStat[];
	total: number;
}

export interface QuestionStatBase {
	asked: number;
	resolved: number;
	correct: number;
	wrong: number;
	skipped: number;
	timed_out: number;
	playback_error: number;
	unfinished: number;
	accuracy: number | null;
}

export interface ArtistStat extends QuestionStatBase {
	author: string;
}

export interface ArtistStatsResponse {
	items: ArtistStat[];
	total: number;
}

export interface TrackStat extends QuestionStatBase {
	key: string;
	title: string;
	author: string;
	source: string | null;
	uri: string | null;
	isrc: string | null;
}

export interface TrackStatsResponse {
	items: TrackStat[];
	total: number;
}

export interface UserStat {
	user_id: string;
	participated: number;
	correct: number;
	wrong: number;
	accuracy: number | null;
}

export interface UserStatsResponse {
	items: UserStat[];
	total: number;
}

export interface UserArtistStat {
	author: string;
	correct: number;
	wrong: number;
	participated: number;
}

export interface UserArtistStatsResponse {
	user_id: string;
	items: UserArtistStat[];
}
