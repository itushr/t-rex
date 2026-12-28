import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { useParams } from "react-router";
import { X } from "lucide-react";
import { draftsToFeatureSpec } from "../immitation/featureTypes";
import {
  deleteChallengeFile,
  fetchChallengeById,
  fetchChallengeFileDownload,
  fetchChallengeFiles,
  trainChallengeImitation,
} from "./challengeApi";
import {
  createInitialSolutionDraft,
  getAllowedModelChoices,
  isModelOption,
  selectChallengeModel,
} from "./challengeState";
import { ResizeHandle } from "./components/ResizeHandle";
import { ChallengeHeader } from "./header/page";
import { Section1 } from "./section1/page";
import { Section2 } from "./section2/page";
import { Section3 } from "./section3/page";
import { Section4 } from "./section4/page";
import { Section5 } from "./section5/page";
import { Section6 } from "./section6/page";
import type {
  ChallengeData,
  ChallengeFileItem,
  ChallengeSolutionDraft,
  LoadedAutoplayModel,
  SelectedDatasetRef,
} from "./types";

const DEFAULT_LEFT_RATIO = 42;
const MIN_LEFT_RATIO = 24;
const MAX_LEFT_RATIO = 72;

const DEFAULT_LEFT_TOP_RATIO = 50;
const MIN_LEFT_TOP_RATIO = 18;
const MAX_LEFT_TOP_RATIO = 84;

const DEFAULT_TOP_RATIO = 60;
const MIN_TOP_RATIO = 18;
const MAX_TOP_RATIO = 84;

type ActiveStageSection = null | "section4" | "section5" | "section6";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function ChallengePage() {
  const { id } = useParams<{ id: string }>();

  const [challenge, setChallenge] = useState<ChallengeData | null>(null);
  const [draft, setDraft] = useState<ChallengeSolutionDraft | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // User's challenge-scoped files (datasets & models)
  const [userDatasets, setUserDatasets] = useState<ChallengeFileItem[]>([]);
  const [userModels, setUserModels] = useState<ChallengeFileItem[]>([]);
  const [selectedDataset, setSelectedDataset] =
    useState<SelectedDatasetRef | null>(null);

  // Sections 4, 5, 6 (all closed by default)
  const [activeStage, setActiveStage] = useState<ActiveStageSection>(null);
  const [loadedAutoplayModel, setLoadedAutoplayModel] =
    useState<LoadedAutoplayModel | null>(null);
  const [isTraining, setIsTraining] = useState(false);
  const [loadingModelId, setLoadingModelId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const [leftRatio, setLeftRatio] = useState<number>(DEFAULT_LEFT_RATIO);
  const [leftTopRatio, setLeftTopRatio] = useState<number>(DEFAULT_LEFT_TOP_RATIO);
  const [topRatio, setTopRatio] = useState<number>(DEFAULT_TOP_RATIO);
  const [draggingAxis, setDraggingAxis] = useState<
    "horizontal" | "left-vertical" | "right-vertical" | null
  >(null);

  const mainContainerRef = useRef<HTMLDivElement>(null);
  const leftColumnRef = useRef<HTMLDivElement>(null);
  const rightColumnRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setActiveStage(null);
    setLoadedAutoplayModel(null);
    setActionNotice(null);

    const challengeId = (id ?? "").trim();
    if (!challengeId) {
      setError("Challenge ID is missing");
      setChallenge(null);
      setDraft(null);
      setLoading(false);
      return () => controller.abort();
    }

    fetchChallengeById(challengeId, controller.signal)
      .then(async (data) => {
        if (controller.signal.aborted) return;
        setChallenge(data);
        setDraft(createInitialSolutionDraft(data));

        // Load user's challenge-scoped datasets & models
        try {
          const files = await fetchChallengeFiles(
            data._id,
            undefined,
            controller.signal
          );
          if (controller.signal.aborted) return;
          const ds = files.filter((f) => f.type === "dataset");
          const ms = files.filter((f) => f.type === "model");
          setUserDatasets(ds);
          setUserModels(ms);

          if (ds.length > 0) {
            setSelectedDataset({
              source: "user",
              id: ds[0].id,
              title: ds[0].display_name,
            });
          } else if (
            Array.isArray(data.test_datasets) &&
            data.test_datasets.length > 0
          ) {
            setSelectedDataset({
              source: "test",
              index: 0,
              title: data.test_datasets[0].title?.trim() || "Dataset 1",
            });
          } else {
            setSelectedDataset(null);
          }
        } catch {
          if (!controller.signal.aborted) {
            setUserDatasets([]);
            setUserModels([]);
          }
        }

        if (!controller.signal.aborted) {
          setLoading(false);
        }
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : "Failed to load challenge"
        );
        setChallenge(null);
        setDraft(null);
        setLoading(false);
      });

    return () => {
      controller.abort();
    };
  }, [id, reloadNonce]);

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

  const startLeftVerticalResize = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      setDraggingAxis("left-vertical");

      const handleMove = (moveEvent: PointerEvent) => {
        const container = leftColumnRef.current;
        if (!container) return;
        const rect = container.getBoundingClientRect();
        if (rect.height <= 0) return;
        const nextPct = ((moveEvent.clientY - rect.top) / rect.height) * 100;
        setLeftTopRatio(clamp(nextPct, MIN_LEFT_TOP_RATIO, MAX_LEFT_TOP_RATIO));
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
      setDraggingAxis("right-vertical");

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

  const handleRun = useCallback(() => {}, []);
  const handleSubmit = useCallback(() => {}, []);

  const handleSelectModel = useCallback((modelId: string) => {
    setDraft((prev) => (prev ? selectChallengeModel(prev, modelId) : prev));
  }, []);

  const handleOpenRecorder = useCallback(() => {
    if (challenge?.type !== "immitation") return;
    setActionNotice(null);
    setActiveStage("section4");
  }, [challenge?.type]);

  const handleDatasetSaved = useCallback((saved: ChallengeFileItem) => {
    setUserDatasets((prev) => [saved, ...prev.filter((f) => f.id !== saved.id)]);
    setSelectedDataset({
      source: "user",
      id: saved.id,
      title: saved.display_name,
    });
    setActiveStage(null);
  }, []);

  const handleDeleteFile = useCallback(
    async (fileId: string, type: "dataset" | "model") => {
      if (!challenge) return;
      try {
        await deleteChallengeFile(challenge._id, fileId);
        if (type === "dataset") {
          setUserDatasets((prev) => {
            const next = prev.filter((f) => f.id !== fileId);
            setSelectedDataset((cur) => {
              if (cur?.source === "user" && cur.id === fileId) {
                if (next.length > 0) {
                  return {
                    source: "user",
                    id: next[0].id,
                    title: next[0].display_name,
                  };
                }
                if (challenge.test_datasets && challenge.test_datasets.length > 0) {
                  return {
                    source: "test",
                    index: 0,
                    title: challenge.test_datasets[0].title?.trim() || "Dataset 1",
                  };
                }
                return null;
              }
              return cur;
            });
            return next;
          });
        } else {
          setUserModels((prev) => prev.filter((f) => f.id !== fileId));
          if (loadedAutoplayModel?.file.id === fileId) {
            setLoadedAutoplayModel(null);
            setActiveStage(null);
          }
        }
      } catch (err) {
        setActionNotice(
          err instanceof Error ? err.message : "Failed to delete file"
        );
      }
    },
    [challenge, loadedAutoplayModel]
  );

  // Download a model artifact and open Section 6 ONLY once the artifact is loaded & ready
  const openAutoplayWithUrl = useCallback(
    async (
      file: ChallengeFileItem,
      url: string,
      autoStartFast: boolean
    ) => {
      const artifactRes = await fetch(url);
      if (!artifactRes.ok) {
        throw new Error(`Failed to download model artifact (${artifactRes.status})`);
      }
      const bytes = new Uint8Array(await artifactRes.arrayBuffer());
      setLoadedAutoplayModel({
        file,
        artifactBytes: bytes,
        artifactJson: null,
        autoStartFast,
      });
      setActiveStage("section6");
    },
    []
  );

  const handleRunTrainedModel = useCallback(
    async (file: ChallengeFileItem) => {
      if (!challenge || loadingModelId) return;
      setActionNotice(null);
      setLoadingModelId(file.id);
      try {
        const res = await fetchChallengeFileDownload(challenge._id, file.id);
        await openAutoplayWithUrl(res.file, res.url, false);
      } catch (err) {
        setActionNotice(
          err instanceof Error ? err.message : "Failed to load trained model"
        );
      } finally {
        setLoadingModelId(null);
      }
    },
    [challenge, loadingModelId, openAutoplayWithUrl]
  );

  // Flash button: train imitation model on selected dataset -> load ONNX -> start Section 6 in fast mode
  const handleFlashTrain = useCallback(async () => {
    if (!challenge || !draft || isTraining) return;
    setActionNotice(null);

    if (challenge.type !== "immitation") {
      setActionNotice("Flash training is currently available for immitation challenges.");
      return;
    }

    if (!selectedDataset) {
      setActionNotice(
        "Select or record a dataset first (click '+' in Datasets to record gameplay)."
      );
      return;
    }

    const featureSpecs = draftsToFeatureSpec(draft.features);
    const featureNames = Object.keys(featureSpecs);
    if (featureNames.length === 0) {
      setActionNotice("Configure at least one feature before training.");
      return;
    }

    const activeActions = Object.entries(draft.actions)
      .filter(([, enabled]) => Boolean(enabled))
      .map(([k]) => k);
    if (activeActions.length === 0) {
      setActionNotice("Enable at least one action before training.");
      return;
    }

    const paramsTab = challenge.solution_template?.find(
      (t) => t.type === "parameters"
    );
    const modelOpt = paramsTab?.options?.find(isModelOption);
    const allowedModels = getAllowedModelChoices(challenge, modelOpt);
    const chosenModel =
      draft.selectedModel || allowedModels[0]?.value || "decision_tree_classifier";

    setIsTraining(true);
    try {
      const trained = await trainChallengeImitation(challenge._id, {
        dataset_id:
          selectedDataset.source === "user" ? selectedDataset.id : undefined,
        test_dataset_index:
          selectedDataset.source === "test" ? selectedDataset.index : undefined,
        model: chosenModel,
        features: featureNames,
        feature_specs: featureSpecs,
        actions: activeActions,
        params: draft.parameters,
        game_settings: draft.gameConfig,
      });

      setUserModels((prev) => [
        trained.file,
        ...prev.filter((m) => m.id !== trained.file.id),
      ]);

      await openAutoplayWithUrl(trained.file, trained.url, true);
    } catch (err) {
      setActionNotice(
        err instanceof Error ? err.message : "Imitation training failed"
      );
    } finally {
      setIsTraining(false);
    }
  }, [challenge, draft, isTraining, selectedDataset, openAutoplayWithUrl]);

  const handleCloseStage = useCallback(() => {
    setActiveStage(null);
  }, []);

  const hasActiveStage = Boolean(
    (activeStage === "section4" &&
      challenge &&
      draft &&
      challenge.type === "immitation") ||
      (activeStage === "section5" && challenge && draft) ||
      (activeStage === "section6" && challenge && loadedAutoplayModel)
  );

  return (
    <div
      className={`min-h-screen md:h-screen w-full flex flex-col bg-background text-foreground md:overflow-hidden ${
        draggingAxis === "horizontal"
          ? "cursor-col-resize select-none"
          : draggingAxis === "left-vertical" || draggingAxis === "right-vertical"
            ? "cursor-row-resize select-none"
            : ""
      }`}
    >
      <ChallengeHeader
        loading={loading}
        isTraining={isTraining}
        onRun={handleRun}
        onFlashTrain={handleFlashTrain}
        onSubmit={handleSubmit}
      />

      {actionNotice && (
        <div className="shrink-0 mx-2.5 mb-2 px-4 py-2 rounded-lg bg-destructive/10 border border-destructive/30 flex items-center justify-between gap-3 text-xs text-destructive">
          <span>{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            aria-label="Dismiss notice"
            className="p-0.5 hover:opacity-75 cursor-pointer"
          >
            <X className="size-3.5" />
          </button>
        </div>
      )}

      {error && !loading ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-card border border-destructive/30 p-6 text-center space-y-3">
            <h2 className="text-base font-semibold text-destructive">
              Unable to load challenge
            </h2>
            <p className="text-sm text-muted-foreground">{error}</p>
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="inline-flex items-center justify-center h-8 px-4 rounded-lg bg-secondary text-secondary-foreground hover:bg-accent text-sm font-medium transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      ) : (
        <main
          ref={mainContainerRef}
          className="flex-1 min-h-0 px-2.5 pb-2.5 flex flex-col md:flex-row gap-2 md:gap-0"
        >
          {/* Left Column: Section 1 (+ vertically resizable Section 4 / 5 / 6 when open) */}
          <div
            ref={leftColumnRef}
            style={{ flexBasis: `${leftRatio}%` }}
            className="w-full md:w-auto md:shrink-0 md:grow-0 min-h-105 md:min-h-0 min-w-0 flex flex-col gap-2 md:gap-0 overflow-hidden"
          >
            <div
              style={hasActiveStage ? { flexBasis: `${leftTopRatio}%` } : undefined}
              className={
                hasActiveStage
                  ? "md:shrink-0 md:grow-0 min-h-60 md:min-h-0 min-w-0 flex flex-col overflow-hidden"
                  : "flex-1 min-h-105 md:min-h-0 min-w-0 flex flex-col overflow-hidden"
              }
            >
              <Section1 challenge={challenge} loading={loading} />
            </div>

            {hasActiveStage && (
              <>
                <ResizeHandle
                  orientation="vertical"
                  isDragging={draggingAxis === "left-vertical"}
                  onPointerDown={startLeftVerticalResize}
                  onDoubleClick={() => setLeftTopRatio(DEFAULT_LEFT_TOP_RATIO)}
                  ariaLabel="Resize challenge description and game section"
                  className="hidden md:flex"
                />

                <div className="flex-1 min-h-72 md:min-h-0 min-w-0 flex flex-col overflow-hidden">
                  {activeStage === "section4" &&
                    challenge &&
                    draft &&
                    challenge.type === "immitation" && (
                      <Section4
                        challenge={challenge}
                        draft={draft}
                        onSaved={handleDatasetSaved}
                        onClose={handleCloseStage}
                      />
                    )}

                  {activeStage === "section5" && challenge && draft && (
                    <Section5
                      challenge={challenge}
                      draft={draft}
                      onClose={handleCloseStage}
                    />
                  )}

                  {activeStage === "section6" &&
                    challenge &&
                    loadedAutoplayModel && (
                      <Section6
                        challenge={challenge}
                        loadedModel={loadedAutoplayModel}
                        onClose={handleCloseStage}
                      />
                    )}
                </div>
              </>
            )}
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
              className="md:shrink-0 md:grow-0 min-h-85 md:min-h-0 min-w-0 flex flex-col overflow-hidden"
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
              isDragging={draggingAxis === "right-vertical"}
              onPointerDown={startVerticalResize}
              onDoubleClick={() => setTopRatio(DEFAULT_TOP_RATIO)}
              ariaLabel="Resize solution and results panes"
              className="hidden md:flex"
            />

            <div className="flex-1 min-h-60 md:min-h-0 min-w-0 flex flex-col overflow-hidden">
              <Section3
                challenge={challenge}
                selectedModel={draft?.selectedModel}
                loading={loading}
                userDatasets={userDatasets}
                userModels={userModels}
                selectedDataset={selectedDataset}
                loadingModelId={loadingModelId}
                onSelectDataset={setSelectedDataset}
                onAddDataset={handleOpenRecorder}
                onDeleteFile={handleDeleteFile}
                onSelectModel={handleSelectModel}
                onRunTrainedModel={handleRunTrainedModel}
              />
            </div>
          </div>
        </main>
      )}
    </div>
  );
}

export default ChallengePage;
