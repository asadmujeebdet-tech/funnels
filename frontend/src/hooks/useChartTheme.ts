import { useMemo } from "react";
import { useWorkspace } from "../state/WorkspaceContext";

/** Single source of truth for chart colours so every ECharts view follows the app theme. */
export function useChartTheme() {
  const { dark } = useWorkspace();
  return useMemo(() => ({
    dark,
    series: dark ? ["#aaa6ff", "#6cc4ee", "#f0b062"] : ["#615eea", "#55a9d8", "#e79a3d"],
    text: dark ? "#c1cad9" : "#475569",
    axis: dark ? "#9aa7bc" : "#64748b",
    axisLine: dark ? "#344158" : "#e2e8f0",
    grid: dark ? "#29364b" : "#eef2f7",
    sliderBg: dark ? "#1b2638" : "#f1f5f9",
    sliderFill: dark ? "#4a4796" : "#c7d2fe",
    tooltip: {
      backgroundColor: dark ? "#172235" : "#ffffff",
      borderColor: dark ? "#36445c" : "#e2e8f0",
      textStyle: { color: dark ? "#e5eaf4" : "#172033" },
    },
  }), [dark]);
}
