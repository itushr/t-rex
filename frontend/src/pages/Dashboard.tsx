import { useEffect, useState, useCallback } from "react";
import { ModelCard, GameplayCard, PlaybackCard } from "../components/dashboard/BentoCards";
import { DetailsModal } from "../components/dashboard/DetailsModal";
import { useDashboardStore } from "../stores/dashboardStore";
import { normalizeGameId } from "../constants/games";
import { navigateTo } from "../utils/navigation";
import Header from "../components/Header";
import { Header2 } from "../components/Header2";

export function Dashboard({ isLocal = false }: { isLocal?: boolean }) {
  const items = useDashboardStore((s) => (isLocal ? s.localItems : s.privateItems));
  const loaded = useDashboardStore((s) => (isLocal ? s.localLoaded : s.privateLoaded));
  const fetchDashboard = useDashboardStore((s) => s.fetchDashboard);

  const [detailsItem, setDetailsItem] = useState<any | null>(null);

  useEffect(() => {
    fetchDashboard(isLocal);
  }, [isLocal, fetchDashboard]);

  const handleCardAction = useCallback((item: any, actionId: string) => {
    const sr = item.sr_no || item.name;
    const gid = normalizeGameId(item.game_id);

    if (actionId === "details") {
      setDetailsItem(item);
      return;
    }

    if (actionId === "autoplay") {
      navigateTo(`/try-web/autoplay/${gid}/${isLocal ? "local" : "private"}/${sr}`);
      return;
    }

    if (actionId === "train-model") {
      navigateTo(`/try-web/train/${gid}?gameplay=${sr}`);
      return;
    }

    if (actionId === "visualize") {
      const vizMode = item.kind === "model" ? "model" : "playback";
      navigateTo(isLocal ? `/visualizer/${vizMode}/local/${sr}` : `/visualize/${vizMode}/private/${sr}`);
      return;
    }
  }, [isLocal]);

  return (
    <div className="min-h-screen bg-background text-foreground px-5 py-10">
      {isLocal ? <Header2 /> : <Header />}
      <div className="mt-20 max-w-275 mx-auto">
        {loaded && items.length === 0 ? (
          <div className="text-center py-24 text-muted-foreground">
            <p className="text-lg">You have no data</p>
            <p className="text-xs mt-2 text-muted-foreground/60">Play a game or train a model to get started</p>
          </div>
        ) : (
          <main className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 auto-rows-25 grid-flow-row-dense gap-2">
            {items.map((it) => {
              const sr = it.sr_no || it.name;
              const gid = normalizeGameId(it.game_id);
              if (it.kind === "model") {
                const u = isLocal ? `/visualizer/model/local/${sr}` : `/try-web/autoplay/${gid}/private/${sr}`;
                return (
                  <ModelCard
                    key={it.id}
                    model={it}
                    isLocal={isLocal}
                    onClick={() => navigateTo(u)}
                    onAction={(act) => handleCardAction(it, act)}
                  />
                );
              }
              if (it.kind === "gameplay") {
                const u = `/try-web/train/${gid}?gameplay=${sr}`;
                return (
                  <GameplayCard
                    key={it.id}
                    gameplay={it}
                    isLocal={isLocal}
                    onClick={() => navigateTo(u)}
                    onAction={(act) => handleCardAction(it, act)}
                  />
                );
              }
              const u = isLocal ? `/visualizer/playback/local/${sr}` : `/visualize/playback/private/${sr}`;
              return (
                <PlaybackCard
                  key={it.id}
                  playback={it}
                  isLocal={isLocal}
                  onClick={() => navigateTo(u)}
                  onAction={(act) => handleCardAction(it, act)}
                />
              );
            })}
          </main>
        )}
      </div>

      <DetailsModal
        item={detailsItem}
        isLocal={isLocal}
        onClose={() => setDetailsItem(null)}
      />
    </div>
  );
}

export default Dashboard;
