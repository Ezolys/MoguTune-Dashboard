import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

import { api } from "../api";
import { Badge, EmptyState, ErrorNotice, Loading, MONO_CELL, PageHeader, Pagination, Panel, TABLE_CLASS } from "../components/ui";
import { formatDateTime, formatNumber, formatPercent, truncate } from "../format";

const LIMIT = 50;
const USER_ARTIST_LIMIT = 10;

const PERIODS: { days: number | null; label: string }[] = [
	{ days: 7, label: "7日" },
	{ days: 30, label: "30日" },
	{ days: 90, label: "90日" },
	{ days: null, label: "全期間" },
];

const TABS = [
	{ id: "playlists", label: "プレイリスト" },
	{ id: "artists", label: "アーティスト" },
	{ id: "tracks", label: "楽曲" },
	{ id: "users", label: "ユーザー" },
] as const;

type StatTab = (typeof TABS)[number]["id"];
type QuestionSort = "asked" | "accuracy";
type UserSort = "correct" | "accuracy" | "participated";

export function QuizStats() {
	const [days, setDays] = useState<number | null>(30);
	const [guildId, setGuildId] = useState<number | undefined>(undefined);
	const [tab, setTab] = useState<StatTab>("playlists");
	const [offset, setOffset] = useState(0);
	const [questionSort, setQuestionSort] = useState<QuestionSort>("asked");
	const [userSort, setUserSort] = useState<UserSort>("correct");
	const [selectedUserId, setSelectedUserId] = useState<number | null>(null);
	const daysParam = days ?? undefined;

	const guildsQuery = useQuery({ queryKey: ["guilds"], queryFn: api.guilds, staleTime: 300_000 });
	const guildStatsQuery = useQuery({
		queryKey: ["quiz-stats", "guilds", days, guildId],
		queryFn: () => api.quizGuilds(daysParam, guildId),
	});
	const playlistsQuery = useQuery({
		queryKey: ["quiz-stats", "playlists", days, guildId, offset],
		queryFn: () => api.quizPlaylists({ days: daysParam, guild_id: guildId, limit: LIMIT, offset }),
		enabled: tab === "playlists",
	});
	const artistsQuery = useQuery({
		queryKey: ["quiz-stats", "artists", days, guildId, questionSort, offset],
		queryFn: () => api.quizArtists({ days: daysParam, guild_id: guildId, sort: questionSort, limit: LIMIT, offset }),
		enabled: tab === "artists",
	});
	const tracksQuery = useQuery({
		queryKey: ["quiz-stats", "tracks", days, guildId, questionSort, offset],
		queryFn: () => api.quizTracks({ days: daysParam, guild_id: guildId, sort: questionSort, limit: LIMIT, offset }),
		enabled: tab === "tracks",
	});
	const usersQuery = useQuery({
		queryKey: ["quiz-stats", "users", days, guildId, userSort, offset],
		queryFn: () => api.quizUsers({ days: daysParam, guild_id: guildId, sort: userSort, limit: LIMIT, offset }),
		enabled: tab === "users",
	});
	const userArtistsQuery = useQuery({
		queryKey: ["quiz-stats", "user-artists", selectedUserId, days, guildId],
		queryFn: () => {
			if (selectedUserId === null) {
				throw new Error("ユーザーが選択されていません");
			}
			return api.quizUserArtists(selectedUserId, { days: daysParam, guild_id: guildId, limit: USER_ARTIST_LIMIT });
		},
		enabled: tab === "users" && selectedUserId !== null,
	});

	const changeDays = (value: number | null) => {
		setDays(value);
		setOffset(0);
		setSelectedUserId(null);
	};
	const changeGuild = (value: string) => {
		setGuildId(value === "" ? undefined : Number(value));
		setOffset(0);
		setSelectedUserId(null);
	};
	const changeTab = (value: StatTab) => {
		setTab(value);
		setOffset(0);
	};
	const changeQuestionSort = (value: QuestionSort) => {
		setQuestionSort(value);
		setOffset(0);
	};
	const changeUserSort = (value: UserSort) => {
		setUserSort(value);
		setOffset(0);
	};

	const guildStats = guildStatsQuery.data;

	return (
		<>
			<PageHeader
				title="クイズ統計"
				description="プレイリスト・アーティスト・楽曲・ユーザーの集計"
				action={
					<div className="flex flex-wrap items-center gap-2">
						<select
							className="select select-sm w-44"
							aria-label="サーバーで絞り込み"
							value={guildId === undefined ? "" : String(guildId)}
							onChange={(event) => changeGuild(event.target.value)}
						>
							<option value="">すべてのサーバー</option>
							{(guildsQuery.data ?? []).map((guild) => (
								<option key={guild.guild_id} value={guild.guild_id}>
									{guild.name}
								</option>
							))}
						</select>
						<div className="join">
							{PERIODS.map((period) => (
								<button
									key={period.label}
									type="button"
									className={`btn btn-sm join-item ${days === period.days ? "btn-active" : ""}`}
									onClick={() => changeDays(period.days)}
								>
									{period.label}
								</button>
							))}
						</div>
					</div>
				}
			/>

			<Panel
				title="サーバー別の実施状況"
				action={
					guildStats && (
						<span className="font-mono text-[10px] tracking-[0.2em] text-base-content/40">
							{formatNumber(guildStats.total)} SERVERS
						</span>
					)
				}
			>
				{guildStatsQuery.isLoading ? (
					<Loading />
				) : guildStatsQuery.error ? (
					<ErrorNotice error={guildStatsQuery.error} />
				) : !guildStats || guildStats.items.length === 0 ? (
					<EmptyState title="クイズ履歴がありません" hint="クイズが終了すると、ここに記録されます" />
				) : (
					<div className="overflow-x-auto">
						<table className={TABLE_CLASS}>
							<thead>
								<tr>
									<th>サーバー</th>
									<th>クイズ回数</th>
									<th>完走</th>
									<th>合計出題数</th>
									<th>参加者延べ</th>
									<th>最終実施</th>
								</tr>
							</thead>
							<tbody>
								{guildStats.items.map((item) => (
									<tr key={item.guild_id}>
										<td className="max-w-xs truncate font-medium" title={item.guild_name ?? String(item.guild_id)}>
											{item.guild_name ?? item.guild_id}
										</td>
										<td className={MONO_CELL}>{formatNumber(item.quizzes)}</td>
										<td className={MONO_CELL}>{formatNumber(item.completed)}</td>
										<td className={MONO_CELL}>{formatNumber(item.questions)}</td>
										<td className={MONO_CELL}>{formatNumber(item.participants)}</td>
										<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>
											{item.last_ended_at ? formatDateTime(item.last_ended_at) : "-"}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</Panel>

			<div className="mt-4 flex flex-wrap items-center gap-2">
				<div className="join">
					{TABS.map((item) => (
						<button
							key={item.id}
							type="button"
							className={`btn btn-sm join-item ${tab === item.id ? "btn-active" : ""}`}
							onClick={() => changeTab(item.id)}
						>
							{item.label}
						</button>
					))}
				</div>
				{(tab === "artists" || tab === "tracks") && (
					<select
						className="select select-sm w-36"
						aria-label="並び替え"
						value={questionSort}
						onChange={(event) => changeQuestionSort(event.target.value as QuestionSort)}
					>
						<option value="asked">出題数順</option>
						<option value="accuracy">正答率順</option>
					</select>
				)}
				{tab === "users" && (
					<select
						className="select select-sm w-44"
						aria-label="並び替え"
						value={userSort}
						onChange={(event) => changeUserSort(event.target.value as UserSort)}
					>
						<option value="correct">正解数順</option>
						<option value="accuracy">正答率順</option>
						<option value="participated">参加問題数順</option>
					</select>
				)}
			</div>

			<div className="mt-3 space-y-4">
				{tab === "playlists" && (
					<Panel title="プレイリスト・アルバム">
						{playlistsQuery.isLoading ? (
							<Loading />
						) : playlistsQuery.error ? (
							<ErrorNotice error={playlistsQuery.error} />
						) : !playlistsQuery.data || playlistsQuery.data.items.length === 0 ? (
							<EmptyState title="プレイリストの記録がありません" hint="新しい記録のクイズを実施すると、ここに集計されます" />
						) : (
							<>
								<div className="overflow-x-auto">
									<table className={TABLE_CLASS}>
										<thead>
											<tr>
												<th>プレイリスト / アルバム</th>
												<th>種別</th>
												<th>配信元</th>
												<th>使用回数</th>
												<th>合計出題数</th>
												<th>元の曲数</th>
												<th>最終使用</th>
											</tr>
										</thead>
										<tbody>
											{playlistsQuery.data.items.map((item) => (
												<tr key={item.key}>
													<td className="max-w-xs truncate font-medium" title={item.name}>
														{truncate(item.name, 50)}
													</td>
													<td>
														<Badge tone={item.kind === "album" ? "blue" : "slate"}>
															{item.kind === "album" ? "アルバム" : "プレイリスト"}
														</Badge>
													</td>
													<td className="text-base-content/60">{item.source ?? "-"}</td>
													<td className={MONO_CELL}>{formatNumber(item.quizzes)}</td>
													<td className={MONO_CELL}>{formatNumber(item.questions)}</td>
													<td className={MONO_CELL}>{formatNumber(item.track_total)}</td>
													<td className={`${MONO_CELL} whitespace-nowrap text-base-content/50`}>
														{formatDateTime(item.last_used_at)}
													</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
								<Pagination
									total={playlistsQuery.data.total}
									limit={LIMIT}
									offset={offset}
									onChange={setOffset}
								/>
							</>
						)}
					</Panel>
				)}

				{tab === "artists" && (
					<Panel title="アーティスト別">
						{artistsQuery.isLoading ? (
							<Loading />
						) : artistsQuery.error ? (
							<ErrorNotice error={artistsQuery.error} />
						) : !artistsQuery.data || artistsQuery.data.items.length === 0 ? (
							<EmptyState title="アーティストの記録がありません" hint="新しい記録のクイズを実施すると、ここに集計されます" />
						) : (
							<>
								<div className="overflow-x-auto">
									<table className={TABLE_CLASS}>
										<thead>
											<tr>
												<th>アーティスト</th>
												<th>出題数</th>
												<th>正解数</th>
												<th>正答率</th>
												<th>誤答数</th>
												<th>スキップ</th>
												<th>タイムアップ</th>
											</tr>
										</thead>
										<tbody>
											{artistsQuery.data.items.map((item) => (
												<tr key={item.author}>
													<td className="max-w-xs truncate font-medium" title={item.author}>
														{truncate(item.author, 50)}
													</td>
													<td className={MONO_CELL}>{formatNumber(item.asked)}</td>
													<td className={MONO_CELL}>{formatNumber(item.correct)}</td>
													<td className={MONO_CELL} title={`確定 ${item.resolved} 問`}>
														{formatPercent(item.accuracy)}
													</td>
													<td className={MONO_CELL}>{formatNumber(item.wrong)}</td>
													<td className={MONO_CELL}>{formatNumber(item.skipped)}</td>
													<td className={MONO_CELL}>{formatNumber(item.timed_out)}</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
								<Pagination total={artistsQuery.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
							</>
						)}
					</Panel>
				)}

				{tab === "tracks" && (
					<Panel title="楽曲別">
						{tracksQuery.isLoading ? (
							<Loading />
						) : tracksQuery.error ? (
							<ErrorNotice error={tracksQuery.error} />
						) : !tracksQuery.data || tracksQuery.data.items.length === 0 ? (
							<EmptyState title="楽曲の記録がありません" hint="新しい記録のクイズを実施すると、ここに集計されます" />
						) : (
							<>
								<div className="overflow-x-auto">
									<table className={TABLE_CLASS}>
										<thead>
											<tr>
												<th>楽曲</th>
												<th>アーティスト</th>
												<th>出題数</th>
												<th>正解数</th>
												<th>正答率</th>
												<th>誤答数</th>
												<th>配信元</th>
											</tr>
										</thead>
										<tbody>
											{tracksQuery.data.items.map((item) => (
												<tr key={item.key}>
													<td className="max-w-xs">
														{item.uri?.startsWith("http") ? (
															<a
																className="link link-hover block truncate font-medium"
																href={item.uri}
																target="_blank"
																rel="noreferrer"
																title={item.title}
															>
																{truncate(item.title, 40)}
															</a>
														) : (
															<span className="block truncate font-medium" title={item.title}>
																{truncate(item.title, 40)}
															</span>
														)}
													</td>
													<td className="max-w-[12rem] truncate text-base-content/70" title={item.author}>
														{truncate(item.author, 30)}
													</td>
													<td className={MONO_CELL}>{formatNumber(item.asked)}</td>
													<td className={MONO_CELL}>{formatNumber(item.correct)}</td>
													<td className={MONO_CELL} title={`確定 ${item.resolved} 問`}>
														{formatPercent(item.accuracy)}
													</td>
													<td className={MONO_CELL}>{formatNumber(item.wrong)}</td>
													<td className="text-base-content/60">{item.source ?? "-"}</td>
												</tr>
											))}
										</tbody>
									</table>
								</div>
								<Pagination total={tracksQuery.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
							</>
						)}
					</Panel>
				)}

				{tab === "users" && (
					<>
						<Panel title="ユーザー別">
							{usersQuery.isLoading ? (
								<Loading />
							) : usersQuery.error ? (
								<ErrorNotice error={usersQuery.error} />
							) : !usersQuery.data || usersQuery.data.items.length === 0 ? (
								<EmptyState title="ユーザーの記録がありません" hint="新しい記録のクイズを実施すると、ここに集計されます" />
							) : (
								<>
									<div className="overflow-x-auto">
										<table className={TABLE_CLASS}>
											<thead>
												<tr>
													<th>ユーザーID</th>
													<th>参加問題数</th>
													<th>正解数</th>
													<th>誤答数</th>
													<th>正答率</th>
													<th>アーティスト別</th>
												</tr>
											</thead>
											<tbody>
												{usersQuery.data.items.map((item) => (
													<tr key={item.user_id}>
														<td className={MONO_CELL}>{item.user_id}</td>
														<td className={MONO_CELL}>{formatNumber(item.participated)}</td>
														<td className={MONO_CELL}>{formatNumber(item.correct)}</td>
														<td className={MONO_CELL}>{formatNumber(item.wrong)}</td>
														<td className={MONO_CELL} title={`参加 ${item.participated} 問`}>
															{formatPercent(item.accuracy)}
														</td>
														<td>
															<button
																type="button"
																className={`btn btn-xs ${selectedUserId === item.user_id ? "btn-active" : ""}`}
																onClick={() => setSelectedUserId(item.user_id)}
															>
																アーティスト別
															</button>
														</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
									<Pagination total={usersQuery.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
								</>
							)}
						</Panel>

						{selectedUserId !== null && (
							<Panel title={`ユーザー ${selectedUserId} のアーティスト別実績`}>
								{userArtistsQuery.isLoading ? (
									<Loading />
								) : userArtistsQuery.error ? (
									<ErrorNotice error={userArtistsQuery.error} />
								) : !userArtistsQuery.data || userArtistsQuery.data.items.length === 0 ? (
									<EmptyState title="該当するアーティストの記録がありません" />
								) : (
									<div className="overflow-x-auto">
										<table className={TABLE_CLASS}>
											<thead>
												<tr>
													<th>アーティスト</th>
													<th>正解数</th>
													<th>誤答数</th>
													<th>参加問題数</th>
												</tr>
											</thead>
											<tbody>
												{userArtistsQuery.data.items.map((item) => (
													<tr key={item.author}>
														<td className="max-w-xs truncate font-medium" title={item.author}>
															{truncate(item.author, 50)}
														</td>
														<td className={MONO_CELL}>{formatNumber(item.correct)}</td>
														<td className={MONO_CELL}>{formatNumber(item.wrong)}</td>
														<td className={MONO_CELL}>{formatNumber(item.participated)}</td>
													</tr>
												))}
											</tbody>
										</table>
									</div>
								)}
							</Panel>
						)}
					</>
				)}
			</div>
		</>
	);
}
