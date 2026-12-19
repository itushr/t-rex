import { useState, useEffect, lazy, Suspense } from "react";
import { parseRoute } from "./router/routeParser";
import { RouteInfo } from "./router/types";
import { Home } from "./pages/Home";
import { Dashboard } from "./pages/Dashboard";
import { Setup } from "./pages/Setup";
import { TryWeb } from "./pages/TryWeb";
import { NotFound } from "./pages/NotFound";
import { useDashboardStore } from "./stores/dashboardStore";
import { useAuthStore } from "./stores/authStore";

const Immitation = lazy(() => import("./pages/Immitation"));
const Reinforcement = lazy(() => import("./pages/Reinforcement"));
const Autoplay = lazy(() => import("./pages/Autoplay"));
const Visualizer = lazy(() => import("./pages/Visualizer"));
const Train = lazy(() => import("./pages/Train"));
const Play = lazy(() => import("./pages/Play"));
const Trex = lazy(() => import("./pages/Trex"));

function LoadingFallback() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function RouteView({ route }: { route: RouteInfo }) {
  if (route.type === "dashboard") return <Dashboard isLocal={route.isLocal} />;
  if (route.type === "setup") return <Setup />;
  if (route.type === "try-web") return <TryWeb />;
  if (route.type === "train") return <Train gameId={route.gameId} />;
  if (route.type === "play") return <Play gameId={route.gameId} />;
  if (route.type === "t-rex") return <Trex />;
  if (route.type === "immitation") return <Immitation gameId={route.gameId} />;
  if (route.type === "reinforcement") return <Reinforcement gameId={route.gameId} />;
  if (route.type === "autoplay" && route.modelName) {
    return <Autoplay gameId={route.gameId} modelName={route.modelName} isPrivate={route.isLocal === false} />;
  }
  if (route.type === "visualizer" && route.vizMode && route.name) {
    return <Visualizer mode={route.vizMode} name={route.name} isPrivate={Boolean(route.isLocal === false)} />;
  }
  if (route.type === "not-found") return <NotFound />;
  return <Home />;
}

export function App() {
  const [route, setRoute] = useState<RouteInfo>(() => parseRoute());

  useEffect(() => {
    const handlePop = () => setRoute(parseRoute());
    window.addEventListener("popstate", handlePop);
    return () => window.removeEventListener("popstate", handlePop);
  }, []);

  // On visit: check /api/auth/me; only if 200, prefetch paginated /api/files
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await useAuthStore.getState().checkMe();
      if (!cancelled && ok) {
        void useDashboardStore.getState().fetchFiles(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Suspense fallback={<LoadingFallback />}>
      <RouteView route={route} />
    </Suspense>
  );
}

export default App;
