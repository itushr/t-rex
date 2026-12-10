import { useMemo } from "react";
import { EChartsLineChart, type ChartConfig } from "@/components/evilcharts/charts/echarts-line-chart";
import type { RLScorePoint } from "@/types/rl";

export interface EpisodeScoreChartProps {
  scoreHistory?: RLScorePoint[];
  scoreLabel?: string;
}

const ROLLING_WINDOW = 10;

export function EpisodeScoreChart({ scoreHistory = [], scoreLabel }: EpisodeScoreChartProps) {
  const { data, bestScore, lastScore, rollingAvg } = useMemo(() => {
    const rows: { episode: number; episodeLabel: string; score: number; avg: number }[] = [];
    let best = 0;
    let sumWindow = 0;

    for (let i = 0; i < scoreHistory.length; i++) {
      const point = scoreHistory[i];
      if (point.score > best) best = point.score;
      sumWindow += point.score;
      if (i >= ROLLING_WINDOW) {
        sumWindow -= scoreHistory[i - ROLLING_WINDOW].score;
      }
      const denom = Math.min(i + 1, ROLLING_WINDOW);
      rows.push({
        episode: point.episode,
        episodeLabel: `Ep ${point.episode}`,
        score: point.score,
        avg: Number((sumWindow / denom).toFixed(1)),
      });
    }

    const last = rows.length > 0 ? rows[rows.length - 1] : null;
    return {
      data: rows,
      bestScore: best,
      lastScore: last?.score ?? 0,
      rollingAvg: last?.avg ?? 0,
    };
  }, [scoreHistory]);

  const chartConfig = useMemo(
    () =>
      ({
        score: {
          label: scoreLabel ? `Score (${scoreLabel})` : "Episode Score",
          colors: {
            light: ["#10b981"],
            dark: ["#10b981"],
          },
        },
        avg: {
          label: `Avg (${ROLLING_WINDOW} ep)`,
          colors: {
            light: ["#38bdf8"],
            dark: ["#38bdf8"],
          },
        },
      }) satisfies ChartConfig,
    [scoreLabel]
  );

  if (data.length === 0) {
    return (
      <div className="p-8 text-center text-xs text-neutral-400 font-mono">
        No completed episodes yet. Start training to plot Score vs Episode!
      </div>
    );
  }

  return (
    <div className="p-4 space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs">
        <div className="p-2 rounded-xl bg-neutral-900/70 border border-neutral-800">
          <div className="text-[10px] text-neutral-400">Episodes</div>
          <div className="text-white font-semibold mt-0.5">{data.length}</div>
        </div>
        <div className="p-2 rounded-xl bg-neutral-900/70 border border-neutral-800">
          <div className="text-[10px] text-neutral-400">
            Last {scoreLabel ? `(${scoreLabel})` : ""}
          </div>
          <div className="text-white font-semibold mt-0.5">{lastScore}</div>
        </div>
        <div className="p-2 rounded-xl bg-neutral-900/70 border border-neutral-800">
          <div className="text-[10px] text-neutral-400">Best</div>
          <div className="text-emerald-400 font-semibold mt-0.5">{bestScore}</div>
        </div>
        <div className="p-2 rounded-xl bg-neutral-900/70 border border-neutral-800">
          <div className="text-[10px] text-neutral-400">Avg ({ROLLING_WINDOW} ep)</div>
          <div className="text-sky-400 font-semibold mt-0.5">{rollingAvg}</div>
        </div>
      </div>

      <div className="dark h-64 w-full rounded-2xl bg-neutral-950/70 border border-neutral-800 [--background:#0f0f11] [--foreground:#ffffff] [--muted-foreground:#a1a1aa] [--border:#27272a]">
        <EChartsLineChart
          data={data}
          config={chartConfig}
          xDataKey="episodeLabel"
          className="h-full w-full p-2"
          animation={false}
          enableHoverReveal
        >
          <EChartsLineChart.Grid />
          <EChartsLineChart.XAxis dataKey="episodeLabel" />
          <EChartsLineChart.YAxis label={scoreLabel} />
          <EChartsLineChart.Legend isClickable />
          <EChartsLineChart.Tooltip />
          <EChartsLineChart.Line dataKey="score" strokeVariant="solid" strokeWidth={1.6}>
            {data.length <= 15 && <EChartsLineChart.Dot variant="default" />}
            <EChartsLineChart.ActiveDot variant="default" />
          </EChartsLineChart.Line>
          <EChartsLineChart.Line dataKey="avg" strokeVariant="dashed" strokeWidth={2}>
            <EChartsLineChart.ActiveDot variant="default" />
          </EChartsLineChart.Line>
        </EChartsLineChart>
      </div>
    </div>
  );
}

export default EpisodeScoreChart;
