import { useEffect, useState, useCallback } from "react";
import { ModelCard, GameplayCard, PlaybackCard } from "../components/dashboard/BentoCards";
import { DetailsModal } from "../components/dashboard/DetailsModal";
import { RenameModal } from "../components/dashboard/RenameModal";
import { DeleteConfirmModal } from "../components/dashboard/DeleteConfirmModal";
import { useDashboardStore } from "../stores/dashboardStore";
import {
  deleteDashboardResource,
  downloadDashboardResource,
  downloadModelDataset,
  renameDashboardResource,
} from "../services/privateApi";
import { normalizeGameId } from "../constants/games";
import { navigateTo } from "../utils/navigation";
import Header from "../components/Header";
import { Header2 } from "../components/Header2";

export function Dashboard({ isLocal = false }: { isLocal?: boolean }) {
  const items = useDashboardStore((s) => (isLocal ? s.localItems : s.privateItems));
  const loaded = useDashboardStore((s) => (isLocal ? s.localLoaded : s.privateLoaded));
  const fetchDashboard = useDashboardStore((s) => s.fetchDashboard);
  const updateItemDisplayName = useDashboardStore((s) => s.updateItemDisplayName);
  const removeItem = useDashboardStore((s) => s.removeItem);

  const [detailsItem, setDetailsItem] = useState<any | null>(null);
  const [renameItem, setRenameItem] = useState<any | null>(null);
  const [deleteItem, setDeleteItem] = useState<any | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboard(isLocal);
  }, [isLocal, fetchDashboard]);

  const handleConfirmRename = useCallback(async (item: any, newName: string) => {
    const sr = String(item.sr_no || item.name);
    const res = await renameDashboardResource(item.kind, sr, newName, isLocal);
    updateItemDisplayName(item.kind, sr, res.display_name || newName, isLocal);
  }, [isLocal, updateItemDisplayName]);

  const handleConfirmDelete = useCallback(async (item: any) => {
    const sr = String(item.sr_no || item.name);
    await deleteDashboardResource(item.kind, sr, isLocal);
    removeItem(item.kind, sr, isLocal);
  }, [isLocal, removeItem]);

  const handleCardAction = useCallback(async (item: any, actionId: string) => {
    const sr = String(item.sr_no || item.name);
    const gid = normalizeGameId(item.game_id);
    setActionError(null);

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

    if (actionId === "download") {
      try {
        await downloadDashboardResource(item.kind, sr, isLocal);
      } catch (err: any) {
        setActionError(err?.message || "Download failed");
      }
      return;
    }

    if (actionId === "dataset") {
      try {
        await downloadModelDataset(sr, isLocal);
      } catch (err: any) {
        setActionError(err?.message || "Dataset download failed");
      }
      return;
    }

    if (actionId === "rename") {
      setRenameItem(item);
      return;
    }

    if (actionId === "delete") {
      setDeleteItem(item);
      return;
    }
  }, [isLocal]);

  return (
    <div className="min-h-screen bg-background text-foreground px-5 py-10">
      {isLocal ? <Header2 /> : <Header />}
      <div className="mt-20 max-w-275 mx-auto">
        {actionError && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-destructive/15 border border-destructive/30 text-xs text-red-300 flex items-center justify-between">
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)} className="text-red-200 hover:text-white cursor-pointer ml-4">
              Dismiss
            </button>
          </div>
        )}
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

      <RenameModal
        item={renameItem}
        onClose={() => setRenameItem(null)}
        onConfirm={handleConfirmRename}
      />

      <DeleteConfirmModal
        item={deleteItem}
        onClose={() => setDeleteItem(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

export default Dashboard;
