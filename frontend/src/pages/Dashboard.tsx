import { useEffect, useState, useCallback, useRef } from "react";
import { ModelCard, GameplayCard, PlaybackCard } from "../components/dashboard/BentoCards";
import { DetailsModal } from "../components/dashboard/DetailsModal";
import { RenameModal } from "../components/dashboard/RenameModal";
import { DeleteConfirmModal } from "../components/dashboard/DeleteConfirmModal";
import { useDashboardStore } from "../stores/dashboardStore";
import { useAuthStore } from "../stores/authStore";
import {
  FileRecord,
  deleteDashboardResource,
  downloadDashboardResource,
  downloadModelDataset,
  renameDashboardResource,
} from "../services/privateApi";
import { normalizeGameId } from "../constants/games";
import { useNavigate } from "react-router";
import Header from "../components/Header";
import { Header2 } from "../components/Header2";

export function Dashboard({ isLocal = false }: { isLocal?: boolean }) {
  const navigate = useNavigate();
  const items = useDashboardStore((s) => (isLocal ? s.localItems : s.privateItems));
  const loaded = useDashboardStore((s) => (isLocal ? s.localLoaded : s.privateLoaded));
  const loadingMore = useDashboardStore((s) => s.loadingMore);
  const hasMore = useDashboardStore((s) => s.hasMore);
  const storeError = useDashboardStore((s) => s.error);
  const fetchDashboard = useDashboardStore((s) => s.fetchDashboard);
  const fetchMoreFiles = useDashboardStore((s) => s.fetchMoreFiles);
  const updateItemDisplayName = useDashboardStore((s) => s.updateItemDisplayName);
  const removeItem = useDashboardStore((s) => s.removeItem);

  const authChecked = useAuthStore((s) => s.authChecked);
  const authenticated = useAuthStore((s) => s.authenticated);
  const authStatus = useAuthStore((s) => s.authStatus);

  const [detailsItem, setDetailsItem] = useState<FileRecord | null>(null);
  const [renameItem, setRenameItem] = useState<FileRecord | null>(null);
  const [deleteItem, setDeleteItem] = useState<FileRecord | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isLocal || authChecked) {
      void fetchDashboard(isLocal);
    }
  }, [isLocal, authChecked, authenticated, fetchDashboard]);

  useEffect(() => {
    if (isLocal || !hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchMoreFiles();
        }
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isLocal, hasMore, fetchMoreFiles, items.length]);

  const handleConfirmRename = useCallback(
    async (item: FileRecord, newName: string) => {
      const res = await renameDashboardResource(item.type, item.id, newName, isLocal);
      updateItemDisplayName(item.id, res.display_name || newName, isLocal);
    },
    [isLocal, updateItemDisplayName]
  );

  const handleConfirmDelete = useCallback(
    async (item: FileRecord) => {
      await deleteDashboardResource(item.type, item.id, isLocal);
      removeItem(item.id, isLocal);
    },
    [isLocal, removeItem]
  );

  const handleCardAction = useCallback(
    async (item: FileRecord, actionId: string) => {
      const gid = normalizeGameId(item.game);
      setActionError(null);

      if (actionId === "details") {
        setDetailsItem(item);
        return;
      }

      if (actionId === "autoplay") {
        navigate(`/try-web/autoplay/${gid}/${isLocal ? "local" : "private"}/${item.id}`);
        return;
      }

      if (actionId === "train-model") {
        navigate(`/try-web/train/${gid}?gameplay=${item.id}`);
        return;
      }

      if (actionId === "visualize") {
        const vizMode = item.type === "model" ? "model" : "playback";
        navigate(
          isLocal ? `/visualizer/${vizMode}/local/${item.id}` : `/visualize/${vizMode}/private/${item.id}`
        );
        return;
      }

      if (actionId === "download") {
        try {
          await downloadDashboardResource(item, isLocal);
        } catch (err: any) {
          setActionError(err?.message || "Download failed");
        }
        return;
      }

      if (actionId === "dataset") {
        try {
          await downloadModelDataset(item, isLocal);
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
    },
    [isLocal, navigate]
  );

  const bannerError =
    actionError ||
    storeError ||
    (!isLocal && authStatus === 500 ? "Unable to verify session right now (server error)." : null);

  return (
    <div className="min-h-screen bg-background flex flex-col text-foreground px-5 py-10">
      {isLocal ? <Header2 /> : <Header />}
      <div className="mt-20 max-w-275 w-full mx-auto">
        {/* {bannerError && (
          <div className="mb-4 px-4 py-2.5 rounded-xl bg-destructive/15 border border-destructive/30 text-xs text-red-300 flex items-center justify-between">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setActionError(null)}
              className="text-red-200 hover:text-white cursor-pointer ml-4"
            >
              Dismiss
            </button>
          </div>
        )} */}
        {(isLocal || authChecked) && loaded && items.length === 0 ? (
          <div className="text-center py-24 text-muted-foreground">
            <p className="text-lg uppercase tracking-widest" style={{ fontFamily: "'Press Start 2P', monospace" }}>You have no data</p>
            <p className="text-2xl font-handwriting mt-2 text-muted-foreground/60">
              Record a game or train a model to get started
            </p>
          </div>
        ) : (
          <>
            <main className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 auto-rows-25 grid-flow-row-dense gap-2">
              {items.map((it) => {
                const gid = normalizeGameId(it.game);
                if (it.type === "model") {
                  const u = isLocal
                    ? `/visualizer/model/local/${it.id}`
                    : `/try-web/autoplay/${gid}/private/${it.id}`;
                  return (
                    <ModelCard
                      key={it.id}
                      model={it}
                      isLocal={isLocal}
                      onClick={() => navigate(u)}
                      onAction={(act) => handleCardAction(it, act)}
                    />
                  );
                }
                if (it.type === "gameplay") {
                  const u = `/try-web/train/${gid}?gameplay=${it.id}`;
                  return (
                    <GameplayCard
                      key={it.id}
                      gameplay={it}
                      isLocal={isLocal}
                      onClick={() => navigate(u)}
                      onAction={(act) => handleCardAction(it, act)}
                    />
                  );
                }
                const u = isLocal
                  ? `/visualizer/playback/local/${it.id}`
                  : `/visualize/playback/private/${it.id}`;
                return (
                  <PlaybackCard
                    key={it.id}
                    playback={it}
                    isLocal={isLocal}
                    onClick={() => navigate(u)}
                    onAction={(act) => handleCardAction(it, act)}
                  />
                );
              })}
            </main>

            {!isLocal && hasMore && (
              <div ref={sentinelRef} className="py-8 flex justify-center">
                {loadingMore && (
                  <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                )}
              </div>
            )}
          </>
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
