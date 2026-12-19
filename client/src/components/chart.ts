/** Recharts をテーマのトークンへ合わせるための共通スタイル */

export const CHART = {
	grid: "rgba(238, 240, 245, 0.08)",
	axis: "#7a8296",
	primary: "#5b9bd5",
	error: "#e5484d",
} as const;

export const AXIS_TICK = { fill: CHART.axis, fontSize: 12, fontFamily: "IBM Plex Mono, monospace" };

export const TOOLTIP_PROPS = {
	contentStyle: {
		backgroundColor: "#11141c",
		border: "1px solid rgba(238, 240, 245, 0.1)",
		borderRadius: 8,
		fontSize: 12,
		fontFamily: "IBM Plex Mono, monospace",
	},
	labelStyle: { color: CHART.axis },
	itemStyle: { color: "#eef0f5" },
} as const;
