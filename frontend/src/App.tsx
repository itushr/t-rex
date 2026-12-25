import { useEffect, lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes, useParams } from "react-router";
import { DEFAULT_GAME_ID, normalizeGameId } from "./constants/games";
import { Home } from "./pages/Home";
import { DashboardPage } from "./modules/dashboard/page";
import { Setup } from "./pages/Setup";
import { TryWeb } from "./pages/TryWeb";
import { NotFound } from "./pages/NotFound";
import { useDashboardFilesStore } from "./modules/dashboard/dashboardStore";
import { useAuthStore } from "./stores/authStore";

const Immitation = lazy(() => import("./pages/Immitation"));
const Reinforcement = lazy(() => import("./pages/Reinforcement"));
const Autoplay = lazy(() => import("./pages/Autoplay"));
const Visualizer = lazy(() => import("./pages/Visualizer"));
const Train = lazy(() => import("./pages/Train"));
const PlayGame = lazy(() => import("./pages/PlayGame"));
const Play = lazy(() => import("./modules/play/page"));
const ImmitationLab = lazy(() => import("./modules/immitation/page"));
const ReinforcementLab = lazy(() => import("./modules/reinforcement/page"));
const AutoplayLab = lazy(() => import("./modules/autoplay/page"));
const Trex = lazy(() => import("./pages/Trex"));

function LoadingFallback() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

function PlayGameRoute() {
  const { gameId } = useParams();
  return <PlayGame gameId={gameId ? normalizeGameId(gameId) : undefined} />;
}

function TrainRoute() {
  const { gameId } = useParams();
  return <Train gameId={gameId ? normalizeGameId(gameId) : DEFAULT_GAME_ID} />;
}

function ImmitationRoute() {
  const { gameId } = useParams();
  return <Immitation gameId={gameId ? normalizeGameId(gameId) : DEFAULT_GAME_ID} />;
}

function ReinforcementRoute() {
  const { gameId } = useParams();
  return <Reinforcement gameId={gameId ? normalizeGameId(gameId) : DEFAULT_GAME_ID} />;
}

function AutoplayRoute() {
  const { a, b, c } = useParams();
  if (!a) return <NotFound />;
  if (c) {
    if (b !== "private" && b !== "local") return <NotFound />;
    return <Autoplay gameId={normalizeGameId(a)} modelName={decodeURIComponent(c)} isPrivate={b === "private"} />;
  }
  if (b) {
    if (a === "private" || a === "local") {
      return <Autoplay gameId={DEFAULT_GAME_ID} modelName={decodeURIComponent(b)} isPrivate={a === "private"} />;
    }
    return <Autoplay gameId={normalizeGameId(a)} modelName={decodeURIComponent(b)} isPrivate={true} />;
  }
  return <Autoplay gameId={DEFAULT_GAME_ID} modelName={decodeURIComponent(a)} isPrivate={true} />;
}

function VisualizerRoute() {
  const { vizMode, scope, name } = useParams();
  if ((vizMode !== "model" && vizMode !== "playback") || !name) return <NotFound />;
  if (scope && scope !== "private" && scope !== "local") return <NotFound />;
  return <Visualizer mode={vizMode} name={decodeURIComponent(name)} isPrivate={scope !== "local"} />;
}

const VIZ_PREFIXES = ["/visualize", "/visualizer", "/try-web/visualize", "/try-web/visualizer"];
const TRAIN_PREFIXES = ["/train", "/tain", "/try-web/train", "/try-web/tain"];
const AUTOPLAY_PREFIXES = ["/autoplay", "/try-web/autoplay"];

export function App() {
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ok = await useAuthStore.getState().checkMe();
      if (!cancelled && ok) {
        void useDashboardFilesStore.getState().fetchInitial(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/setup" element={<Setup />} />
          <Route path="/t-rex" element={<Trex />} />
          <Route path="/play/:gameId" element={<Play />} />
          <Route path="/lab/immitation" element={<ImmitationLab />} />
          <Route path="/lab/imitation" element={<ImmitationLab />} />
          <Route path="/lab/reinforcement" element={<ReinforcementLab />} />
          <Route path="/lab/reinforecement" element={<ReinforcementLab />} />
          <Route path="/lab/autoplay/:id" element={<AutoplayLab />} />
          <Route path="/playgame" element={<PlayGameRoute />} />
          <Route path="/playgame/:gameId" element={<PlayGameRoute />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/try-web" element={<TryWeb />} />
          <Route path="/try-web/immitation" element={<ImmitationRoute />} />
          <Route path="/try-web/immitation/:gameId" element={<ImmitationRoute />} />
          <Route path="/try-web/imitation" element={<ImmitationRoute />} />
          <Route path="/try-web/imitation/:gameId" element={<ImmitationRoute />} />
          <Route path="/try-web/reinforcement" element={<ReinforcementRoute />} />
          <Route path="/try-web/reinforcement/:gameId" element={<ReinforcementRoute />} />
          <Route path="/try-web/reinforce" element={<ReinforcementRoute />} />
          <Route path="/try-web/reinforce/:gameId" element={<ReinforcementRoute />} />

          {TRAIN_PREFIXES.flatMap((prefix) => [
            <Route key={prefix} path={prefix} element={<TrainRoute />} />,
            <Route key={`${prefix}-g`} path={`${prefix}/:gameId`} element={<TrainRoute />} />,
          ])}

          {AUTOPLAY_PREFIXES.flatMap((prefix) => [
            <Route key={`${prefix}-1`} path={`${prefix}/:a`} element={<AutoplayRoute />} />,
            <Route key={`${prefix}-2`} path={`${prefix}/:a/:b`} element={<AutoplayRoute />} />,
            <Route key={`${prefix}-3`} path={`${prefix}/:a/:b/:c`} element={<AutoplayRoute />} />,
          ])}

          {VIZ_PREFIXES.flatMap((prefix) => [
            <Route key={`${prefix}-2`} path={`${prefix}/:vizMode/:name`} element={<VisualizerRoute />} />,
            <Route key={`${prefix}-3`} path={`${prefix}/:vizMode/:scope/:name`} element={<VisualizerRoute />} />,
            <Route key={`${prefix}-2t`} path={`${prefix}/:vizMode/:name/tree/:treeId`} element={<VisualizerRoute />} />,
            <Route key={`${prefix}-3t`} path={`${prefix}/:vizMode/:scope/:name/tree/:treeId`} element={<VisualizerRoute />} />,
          ])}

          <Route path="/try-web/:gameId" element={<ImmitationRoute />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
