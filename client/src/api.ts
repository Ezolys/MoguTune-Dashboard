import type {
	ActiveQuizResponse,
	AnalysisDetail,
	AnalysisListResponse,
	AnalysisQueueResponse,
	AnalysisQueueStatus,
	ArtistStatsResponse,
	CommandLogsResponse,
	CommandSummary,
	ErrorDetail,
	ErrorsResponse,
	ErrorSummary,
	FeedbackResponse,
	FeedbackStatus,
	FeedbackType,
	Guild,
	GuildQuizStatsResponse,
	MaintenanceState,
	PlaylistStatsResponse,
	QuizHistoryResponse,
	QuizSummary,
	StatusResponse,
	TrackStatsResponse,
	UserArtistStatsResponse,
	UserStatsResponse,
} from "./types";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
	const response = await fetch(`${BASE}${path}`, {
		headers: { "Content-Type": "application/json" },
		...init,
	});
	if (!response.ok) {
		const body = (await response.json().catch(() => null)) as { detail?: string } | null;
		throw new Error(body?.detail ?? `HTTP ${response.status}`);
	}
	return (await response.json()) as T;
}

function query(params: Record<string, string | number | boolean | undefined>): string {
	const search = new URLSearchParams();
	for (const [key, value] of Object.entries(params)) {
		if (value !== undefined && value !== "") {
			search.set(key, String(value));
		}
	}
	const text = search.toString();
	return text ? `?${text}` : "";
}

export const api = {
	me: () => request<{ email: string | null }>("/me"),
	status: () => request<StatusResponse>("/status"),
	guilds: () => request<Guild[]>("/guilds"),

	commandSummary: (days: number, guildId?: string) =>
		request<CommandSummary>(`/commands/summary${query({ days, guild_id: guildId })}`),
	commandLogs: (params: { limit: number; offset: number; guild_id?: string; command?: string; ok?: boolean; q?: string }) =>
		request<CommandLogsResponse>(`/commands/logs${query({ ...params })}`),
	commandFilters: () => request<{ commands: string[] }>("/commands/filters"),

	quizActive: () => request<ActiveQuizResponse>("/quiz/active"),
	quizHistory: (params: { limit: number; offset: number; guild_id?: string }) =>
		request<QuizHistoryResponse>(`/quiz/history${query({ ...params })}`),
	quizSummary: (days: number, guildId?: string) => request<QuizSummary>(`/quiz/summary${query({ days, guild_id: guildId })}`),
	quizGuilds: (days?: number, guildId?: string) =>
		request<GuildQuizStatsResponse>(`/quiz/guilds${query({ days, guild_id: guildId })}`),
	quizPlaylists: (params: { days?: number; guild_id?: string; limit: number; offset: number }) =>
		request<PlaylistStatsResponse>(`/quiz/playlists${query({ ...params })}`),
	quizArtists: (params: { days?: number; guild_id?: string; sort: "asked" | "accuracy"; limit: number; offset: number }) =>
		request<ArtistStatsResponse>(`/quiz/artists${query({ ...params })}`),
	quizTracks: (params: { days?: number; guild_id?: string; sort: "asked" | "accuracy"; limit: number; offset: number }) =>
		request<TrackStatsResponse>(`/quiz/tracks${query({ ...params })}`),
	quizUsers: (params: {
		days?: number;
		guild_id?: string;
		sort: "correct" | "accuracy" | "participated";
		limit: number;
		offset: number;
	}) => request<UserStatsResponse>(`/quiz/users${query({ ...params })}`),
	quizUserArtists: (userId: string, params: { days?: number; guild_id?: string; limit?: number }) =>
		request<UserArtistStatsResponse>(`/quiz/users/${userId}/artists${query({ ...params })}`),

	errorSummary: (days: number) => request<ErrorSummary>(`/errors/summary${query({ days })}`),
	errors: (params: { limit: number; offset: number; source?: string; q?: string }) =>
		request<ErrorsResponse>(`/errors${query({ ...params })}`),
	errorDetail: (errorCode: string) => request<ErrorDetail>(`/errors/${encodeURIComponent(errorCode)}`),

	maintenance: () => request<MaintenanceState>("/maintenance"),
	updateMaintenance: (enabled: boolean, message: string | null) =>
		request<MaintenanceState>("/maintenance", { method: "PUT", body: JSON.stringify({ enabled, message }) }),

	analysisList: (params: { q?: string; limit: number; offset: number }) =>
		request<AnalysisListResponse>(`/analysis/list${query({ ...params })}`),
	analysisDetail: (videoId: string) => request<AnalysisDetail>(`/analysis/${encodeURIComponent(videoId)}`),
	analysisQueue: (url: string, force = false) =>
		request<AnalysisQueueResponse>("/analysis/queue", { method: "POST", body: JSON.stringify({ url, force }) }),
	analysisJobs: () => request<AnalysisQueueStatus>("/analysis/queue"),

	feedback: (params: { limit: number; offset: number; type?: FeedbackType; status?: FeedbackStatus }) =>
		request<FeedbackResponse>(`/feedback${query({ ...params })}`),
	fixFeedbackTitle: (feedbackId: string, title: string, artist: string | null) =>
		request<{ video_id: string; status?: FeedbackStatus }>(`/feedback/${encodeURIComponent(feedbackId)}/title`, {
			method: "PUT",
			body: JSON.stringify({ title, artist }),
		}),
	fixFeedbackChorus: (feedbackId: string, startTime: number, endTime: number | null) =>
		request<{ video_id: string; status?: FeedbackStatus }>(`/feedback/${encodeURIComponent(feedbackId)}/chorus`, {
			method: "PUT",
			body: JSON.stringify({ start_time: startTime, end_time: endTime }),
		}),
	deleteFeedback: (feedbackId: string) =>
		request<{ deleted: number }>(`/feedback/${encodeURIComponent(feedbackId)}`, { method: "DELETE" }),
	deleteTitleOverride: (videoId: string) =>
		request<{ deleted: number }>(`/overrides/titles/${encodeURIComponent(videoId)}`, { method: "DELETE" }),
	deleteChorusOverride: (videoId: string) =>
		request<{ deleted: number }>(`/overrides/chorus/${encodeURIComponent(videoId)}`, { method: "DELETE" }),
};
