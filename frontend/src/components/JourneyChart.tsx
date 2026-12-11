import { LazyEChart } from "./LazyEChart";
import type { Journey } from "../types";
import { useChartTheme } from "../hooks/useChartTheme";

export function JourneyChart({ journey }: { journey: Journey }) {
  const t = useChartTheme();
  const isLongJourney = journey.events.length > 12;
  return (
    <div className="overflow-x-auto">
      <div style={{ minWidth: isLongJourney ? Math.max(1000, journey.events.length * 82) : undefined }}>
        <LazyEChart
          style={{ height: 350, width: isLongJourney ? Math.max(1000, journey.events.length * 82) : "100%" }}
          notMerge
          option={{
            color: t.series,
            grid: { left: 58, right: 58, top: 42, bottom: isLongJourney ? 98 : 72 },
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, ...t.tooltip },
            legend: { data: ["Active users", "Event count", "Population drop"], bottom: isLongJourney ? 28 : 0, textStyle: { color: t.text, fontSize: 11 } },
            dataZoom: isLongJourney ? [
              { type: "inside", xAxisIndex: 0, zoomOnMouseWheel: true, moveOnMouseMove: true },
              { type: "slider", xAxisIndex: 0, bottom: 2, height: 16, borderColor: "transparent", backgroundColor: t.sliderBg, fillerColor: t.sliderFill },
            ] : undefined,
            xAxis: {
              type: "category",
              data: journey.events.map((event) => event.eventName),
              axisLabel: { rotate: journey.events.length > 5 ? 40 : 0, interval: journey.events.length > 12 ? Math.ceil(journey.events.length / 30) - 1 : 0, color: t.axis, width: 105, overflow: "truncate" },
              axisLine: { lineStyle: { color: t.axisLine } },
            },
            yAxis: [
              { type: "value", name: "Users / events", axisLabel: { color: t.axis }, splitLine: { lineStyle: { color: t.grid } } },
              { type: "value", name: "Drop %", axisLabel: { formatter: "{value}%", color: t.axis }, splitLine: { show: false } },
            ],
            series: [
              { name: "Active users", type: "bar", data: journey.events.map((event) => event.activeUsers), barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] } },
              { name: "Event count", type: "bar", data: journey.events.map((event) => event.eventCount), barMaxWidth: 28, itemStyle: { borderRadius: [4, 4, 0, 0] } },
              {
                name: "Population drop",
                type: "line",
                yAxisIndex: 1,
                data: journey.events.map((event) => event.dropPercentage === null ? null : Number(event.dropPercentage.toFixed(1))),
                connectNulls: false,
                symbolSize: 6,
                lineStyle: { color: t.series[2], width: 2 },
                itemStyle: { color: t.series[2] },
              },
            ],
          }}
        />
      </div>
    </div>
  );
}
