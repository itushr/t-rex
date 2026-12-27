import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useParams } from "react-router";
import { createInitialSolutionDraft } from "./challengeState";
import { ResizeHandle } from "./components/ResizeHandle";
import { ChallengeHeader } from "./header/page";
import { fetchChallengeById } from "./mockChallengeApi";
import { Section1 } from "./section1/page";
import { Section2 } from "./section2/page";
import { Section3 } from "./section3/page";
import type { ChallengeData, ChallengeSolutionDraft } from "./types";

const DEFAULT_LEFT_RATIO = 42;
const MIN_LEFT_RATIO = 24;
const MAX_LEFT_RATIO = 72;

const DEFAULT_TOP_RATIO = 60;
const MIN_TOP_RATIO = 18;
const MAX_TOP_RATIO = 84;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function ChallengePage() {
  const { id } = useParams<{ id: string }>();

  const [challenge, setChallenge] = useState<ChallengeData | null>(null);
  const [draft, setDraft] = useState<ChallengeSolutionDraft | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const [leftRatio, setLeftRatio] = useState<number>(DEFAULT_LEFT_RATIO);
  const [topRatio, setTopRatio] = useState<number>(DEFAULT_TOP_RATIO);
  const [draggingAxis, setDraggingAxis] = useState<"horizontal" | "vertical" | null>(null);

  const mainContainerRef = useRef<HTMLDivElement>(null);
  const rightColumnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchChallengeById(id ?? "1", controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setChallenge(data);
        setDraft(createInitialSolutionDraft(data));
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Failed to load challenge");
        setChallenge(null);
        setDraft(null);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [id]);

  const startHorizontalResize = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDraggingAxis("horizontal");

      const handleMove = (moveEvent: PointerEvent) => {
        const container = mainContainerRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        if (rect.width <= 0) return;
        const nextPct = ((moveEvent.clientX - rect.left) / rect.width) * 100;
        setLeftRatio(clamp(nextPct, MIN_LEFT_RATIO, MAX_LEFT_RATIO));
      };

      const handleUp = () => {
        setDraggingAxis(null);
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleUp);
      };

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleUp);
    },
    []
  );

  const startVerticalResize = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDraggingAxis("vertical");

      const handleMove = (moveEvent: PointerEvent) => {
        const container = rightColumnRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        if (rect.height <= 0) return;
        const nextPct = ((moveEvent.clientY - rect.top) / rect.height) * 100;
        setTopRatio(clamp(nextPct, MIN_TOP_RATIO, MAX_TOP_RATIO));
      };

      const handleUp = () => {
        setDraggingAxis(null);
        window.removeEventListener("pointermove", handleMove);
        window.removeEventListener("pointerup", handleUp);
        window.removeEventListener("pointercancel", handleUp);
      };

      window.addEventListener("pointermove", handleMove);
      window.addEventListener("pointerup", handleUp);
      window.addEventListener("pointercancel", handleUp);
    },
    []
  );

  // Run and Submit intentionally do nothing for now
  const handleRun = useCallback(() => {}, []);
  const handleSubmit = useCallback(() => {}, []);

  return (
    <div
      className={`min-h-screen md:h-screen w-full flex flex-col bg-background text-foreground md:overflow-hidden ${
        draggingAxis === "horizontal"
          ? "cursor-col-resize select-none"
          : draggingAxis === "vertical"
            ? "cursor-row-resize select-none"
            : ""
      }`}
    >
      <ChallengeHeader
        loading={loading}
        onRun={handleRun}
        onSubmit={handleSubmit}
      />

      {error && !loading ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-card border border-destructive/30 p-6 text-center space-y-2">
            <h2 className="text-sm font-semibold text-destructive">
              Unable to load challenge
            </h2>
            <p className="text-xs text-muted-foreground">{error}</p>
          </div>
        </div>
      ) : (
        <main
          ref={mainContainerRef}
          className="flex-1 min-h-0 px-2.5 pb-2.5 flex flex-col md:flex-row gap-2 md:gap-0"
        >
          {/* Left Pane: Section 1 (Problem / Submissions / Leaderboard / Discussion) */}
          <div
            style={{ flexBasis: `${leftRatio}%` }}
            className="w-full md:w-auto md:shrink-0 md:grow-0 min-h-[420px] md:min-h-0 min-w-0 flex flex-col"
          >
            <Section1 challenge={challenge} loading={loading} />
          </div>

          {/* Horizontal Divider (Desktop) */}
          <ResizeHandle
            orientation="horizontal"
            isDragging={draggingAxis === "horizontal"}
            onPointerDown={startHorizontalResize}
            onDoubleClick={() => setLeftRatio(DEFAULT_LEFT_RATIO)}
            ariaLabel="Resize problem and workspace panes"
            className="hidden md:flex"
          />

          {/* Right Column: Section 2 (Top) + Section 3 (Bottom) */}
          <div
            ref={rightColumnRef}
            className="flex-1 min-w-0 min-h-0 flex flex-col gap-2 md:gap-0 overflow-hidden"
          >
            <div
              style={{ flexBasis: `${topRatio}%` }}
              className="md:shrink-0 md:grow-0 min-h-[340px] md:min-h-0 min-w-0 flex flex-col overflow-hidden"
            >
              <Section2
                challenge={challenge}
                draft={draft}
                loading={loading}
                onChangeDraft={setDraft}
              />
            </div>

            {/* Vertical Divider (Desktop) */}
            <ResizeHandle
              orientation="vertical"
              isDragging={draggingAxis === "vertical"}
              onPointerDown={startVerticalResize}
              onDoubleClick={() => setTopRatio(DEFAULT_TOP_RATIO)}
              ariaLabel="Resize solution and results panes"
              className="hidden md:flex"
            />

            <div className="flex-1 min-h-[240px] md:min-h-0 min-w-0 flex flex-col overflow-hidden">
              <Section3
                challenge={challenge}
                selectedModel={draft?.selectedModel}
                loading={loading}
              />
            </div>
          </div>
        </main>
      )}
    </div>
  );
}

export default ChallengePage;
