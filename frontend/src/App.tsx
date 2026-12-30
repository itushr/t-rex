import { useEffect, lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import { Home } from "./pages/Home";
import { Lab } from "./pages/Lab";
import { DashboardPage } from "./modules/dashboard/page";
import { NotFound } from "./pages/NotFound";
import { useDashboardFilesStore } from "./modules/dashboard/dashboardStore";
import { useAuthStore } from "./stores/authStore";

const Play = lazy(() => import("./modules/play/page"));
const ImmitationLab = lazy(() => import("./modules/immitation/page"));
const ReinforcementLab = lazy(() => import("./modules/reinforcement/page"));
const AutoplayLab = lazy(() => import("./modules/autoplay/page"));
const ChallengesPage = lazy(() => import("./modules/challenges/page"));
const ChallengePage = lazy(() => import("./modules/challenge/page"));

function LoadingFallback() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center">
      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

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
          <Route path="/lab" element={<Lab />} />
          <Route path="/play/:gameId" element={<Play />} />
          <Route path="/lab/immitation" element={<ImmitationLab />} />
          <Route path="/lab/imitation" element={<ImmitationLab />} />
          <Route path="/lab/reinforcement" element={<ReinforcementLab />} />
          <Route path="/lab/reinforecement" element={<ReinforcementLab />} />
          <Route path="/lab/autoplay/:id" element={<AutoplayLab />} />
          <Route path="/challenges" element={<ChallengesPage />} />
          <Route path="/challenge/:id" element={<ChallengePage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default App;
