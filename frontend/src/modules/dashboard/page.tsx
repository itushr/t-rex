import { useCallback, useEffect, useRef, useState } from "react";
import Header from "../../components/Header";
import type { DashboardListItem } from "../../components/modules/fileApi";
import { useAuthStore } from "../../stores/authStore";
import { DashboardCard } from "./DashboardCard";
import { useDashboardFilesStore } from "./dashboardStore";
import { EmptyState } from "./EmptyState";
import { ModelModal } from "./ModelModal";

export function DashboardPage() {
  const items = useDashboardFilesStore((s) => s.items);
  const loaded = useDashboardFilesStore((s) => s.loaded);
  const loading = useDashboardFilesStore((s) => s.loading);
  const loadingMore = useDashboardFilesStore((s) => s.loadingMore);
  const hasMore = useDashboardFilesStore((s) => s.hasMore);
  const fetchInitial = useDashboardFilesStore((s) => s.fetchInitial);
  const fetchMore = useDashboardFilesStore((s) => s.fetchMore);

  const authChecked = useAuthStore((s) => s.authChecked);
  const authenticated = useAuthStore((s) => s.authenticated);
  const userId = useAuthStore((s) => s.userId);

  const [selectedModel, setSelectedModel] = useState<DashboardListItem | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const handleSelectModel = useCallback((item: DashboardListItem) => {
    setSelectedModel(item);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedModel(null);
  }, []);

  useEffect(() => {
    if (authChecked) {
      void fetchInitial();
    }
  }, [authChecked, authenticated, userId, fetchInitial]);

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          void fetchMore();
        }
      },
      { rootMargin: "300px" }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, fetchMore, items.length]);

  const showEmpty = authChecked && loaded && items.length === 0;
  const showInitialSpinner = (!authChecked || (loading && !loaded)) && items.length === 0;

  return (
    <div className="min-h-screen bg-background flex flex-col text-foreground px-5 py-10">
      <Header />
      <div className="mt-20 max-w-275 w-full mx-auto">
        {showInitialSpinner ? (
          <div className="py-24 flex justify-center">
            <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : showEmpty ? (
          <EmptyState />
        ) : (
          <>
            <main className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 auto-rows-25 grid-flow-row-dense gap-2">
              {items.map((item) => (
                <DashboardCard
                  key={item.id}
                  item={item}
                  onSelectModel={handleSelectModel}
                />
              ))}
            </main>

            {hasMore && (
              <div ref={sentinelRef} className="py-8 flex justify-center">
                {loadingMore && (
                  <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                )}
              </div>
            )}
          </>
        )}
      </div>

      {selectedModel && <ModelModal item={selectedModel} onClose={handleCloseModal} />}
    </div>
  );
}

export default DashboardPage;
