import { useMemo } from "react";
import { EChartsLineChart, type ChartConfig } from "@/components/evilcharts/charts/echarts-line-chart";

export interface EpisodeScorePoint {
  episode: number;
  score: number;
}

export interface EpisodeScoreChartProps {
  scoreHistory?: EpisodeScorePoint[];
  scoreLabel?: string;
}

const CHART_CONFIG = {
  score: {
    label: "Score",
    colors: {
      light: ["#10b981"],
      dark: ["#10b981"],
    },
  },
} satisfies ChartConfig;

export function EpisodeScoreChart({ scoreHistory = [] }: EpisodeScoreChartProps) {
  const data = useMemo(
    () =>
      scoreHistory.map((point) => ({
        episode: point.episode,
        episodeLabel: `Ep ${point.episode}`,
        score: point.score,
      })),
    [scoreHistory]
  );

  if (data.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-neutral-400 font-mono">
        No completed episodes yet. Start training to plot Score vs Episode!
      </div>
    );
  }

  return (
    <div className="dark h-64 w-full p-2 [--background:#0f0f11] [--foreground:#ffffff] [--muted-foreground:#a1a1aa] [--border:#27272a]">
      <EChartsLineChart
        data={data}
        config={CHART_CONFIG}
        xDataKey="episodeLabel"
        className="h-full w-full"
        animation={false}
        enableHoverReveal
      >
        <EChartsLineChart.Grid />
        <EChartsLineChart.YAxis />
        <EChartsLineChart.Tooltip />
        <EChartsLineChart.Line dataKey="score" strokeVariant="solid" strokeWidth={1.6}>
          {data.length <= 15 && <EChartsLineChart.Dot variant="default" />}
          <EChartsLineChart.ActiveDot variant="default" />
        </EChartsLineChart.Line>
      </EChartsLineChart>
    </div>
  );
}

export default EpisodeScoreChart;
