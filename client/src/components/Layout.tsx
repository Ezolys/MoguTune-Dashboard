import { useQuery } from "@tanstack/react-query";
import { AudioLines, ChartColumn, LayoutDashboard, Menu, MessageSquare, Music2, Server, Terminal, TriangleAlert, Wrench } from "lucide-react";
import { Fragment, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { api } from "../api";
import logoUrl from "../assets/logo.png";
import { Status } from "./ui";

const NAV_GROUPS = [
	{
		items: [{ to: "/", label: "概要", icon: LayoutDashboard }],
	},
	{
		title: "クイズ・楽曲",
		items: [
			{ to: "/quiz", label: "クイズ", icon: AudioLines },
			{ to: "/quiz-stats", label: "クイズ統計", icon: ChartColumn },
			{ to: "/analysis", label: "サビ解析", icon: Music2 },
		],
	},
	{
		title: "利用状況",
		items: [
			{ to: "/commands", label: "コマンド", icon: Terminal },
			{ to: "/feedback", label: "フィードバック", icon: MessageSquare },
			{ to: "/guilds", label: "サーバー", icon: Server },
		],
	},
	{
		title: "システム",
		items: [
			{ to: "/errors", label: "エラー", icon: TriangleAlert },
			{ to: "/maintenance", label: "メンテナンス", icon: Wrench },
		],
	},
];

const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export function Layout() {
	const [drawerOpen, setDrawerOpen] = useState(false);
	const location = useLocation();
	const statusQuery = useQuery({ queryKey: ["status"], queryFn: api.status, refetchInterval: 15_000 });
	const meQuery = useQuery({ queryKey: ["me"], queryFn: api.me, staleTime: Infinity });

	const online = statusQuery.data?.online ?? false;
	const version = statusQuery.data?.status?.version;
	const currentLabel = NAV_ITEMS.find((item) => item.to === location.pathname)?.label ?? "";

	return (
		<div className="drawer lg:drawer-open">
			<input
				id="nav-drawer"
				type="checkbox"
				className="drawer-toggle"
				checked={drawerOpen}
				onChange={(event) => setDrawerOpen(event.target.checked)}
			/>
			<div className="drawer-content flex min-h-screen flex-col">
				<header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-base-100/90 px-4 backdrop-blur lg:px-8">
					<label htmlFor="nav-drawer" className="btn btn-ghost btn-sm btn-square lg:hidden" aria-label="メニューを開く">
						<Menu className="size-4" />
					</label>
					<span className="text-sm font-bold text-fg">{currentLabel}</span>
					<div className="ml-auto flex items-center gap-4 text-xs">
						<Status tone={online ? "green" : "red"} blink={!online} className="text-sm text-fg">
							{online ? "オンライン" : "オフライン"}
						</Status>
						{version && <span className="hidden font-mono text-fg-3 sm:inline">v{version}</span>}
						{meQuery.data?.email && (
							<span className="hidden max-w-40 truncate font-mono text-fg-3 md:inline" title={meQuery.data.email}>
								{meQuery.data.email}
							</span>
						)}
					</div>
				</header>
				<main className="min-w-0 flex-1 p-4 lg:px-8 lg:py-6">
					<div className="mx-auto w-full max-w-[1440px]">
						<Outlet />
					</div>
				</main>
			</div>
			<div className="drawer-side z-40">
				<label htmlFor="nav-drawer" aria-label="メニューを閉じる" className="drawer-overlay" />
				<aside className="flex min-h-full w-64 flex-col border-r border-line bg-deep">
					<div className="flex items-center gap-3 px-5 py-5">
						<img src={logoUrl} alt="" className="size-9 shrink-0" />
						<div>
							<p className="text-base leading-none font-bold text-fg">MoguTune</p>
							<p className="mt-1 font-mono text-xs text-fg-3">Dashboard</p>
						</div>
					</div>
					<nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="メインナビゲーション">
						{NAV_GROUPS.map((group) => (
							<Fragment key={group.title ?? "top"}>
								{group.title && <p className="px-3 pt-6 pb-2 text-xs text-fg-3">{group.title}</p>}
								<ul className="space-y-0.5">
									{group.items.map((item) => (
										<li key={item.to}>
											<NavLink
												to={item.to}
												end={item.to === "/"}
												onClick={() => setDrawerOpen(false)}
												className={({ isActive }) =>
													`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${
														isActive ? "nav-active font-bold" : "text-fg-2 hover:bg-base-200 hover:text-fg"
													}`
												}
											>
												<item.icon className="size-4 shrink-0" />
												{item.label}
											</NavLink>
										</li>
									))}
								</ul>
							</Fragment>
						))}
					</nav>
					<div className="border-t border-line px-5 py-4">
						<Status tone={online ? "green" : "red"} blink={!online} className="text-xs text-fg-2">
							{online ? "稼働中" : "停止中"}
						</Status>
					</div>
				</aside>
			</div>
		</div>
	);
}
