import { extractCurrentPacmanFeatures, PacmanFeatureSample } from "../recorder";
import { extractPacmanRLState, serializePacmanState } from "../rl/state";
import { createPacmanController, PacmanController } from "../controller";
import { loadModelPredictor, type LoadedModelPredictor } from "../../../services/modelPredictor";

export interface PacmanAutoplayStep extends PacmanFeatureSample {
  time: number;
  action: string;
  score: number;
  crashed: boolean;
}

export class OnnxPacmanAutoplay {
  private loaded: LoadedModelPredictor | null = null;
  private intervalId: number | null = null;
  private active = false;
  private isBusy = false;
  private startTime = 0;
  private fallbackController: PacmanController | null = null;
  public onStep?: (step: PacmanAutoplayStep) => void;

  async init(modelName: string, isPrivate = false): Promise<boolean> {
    this.loaded = await loadModelPredictor(modelName, isPrivate, {
      extractRLState: () => extractPacmanRLState(),
      serializeRLState: serializePacmanState,
    });
    return Boolean(this.loaded);
  }

  start(controllerGetter: () => PacmanController | null): void {
    if (this.active || !this.loaded) return;
    this.active = true;
    this.startTime = Date.now();

    this.intervalId = window.setInterval(async () => {
      const rawCtrl = controllerGetter?.();
      const ctrl = rawCtrl && typeof rawCtrl.dispatchAction === "function"
        ? rawCtrl
        : (this.fallbackController ??= createPacmanController());

      if (!this.loaded || this.isBusy) return;
      if (!ctrl.isPlaying()) return;

      this.isBusy = true;
      try {
        const raw = extractCurrentPacmanFeatures();
        const win = typeof window !== "undefined" ? (window as any) : null;
        const canMove = typeof win?.canMovePacman === "function" ? win.canMovePacman : null;
        const dirPairs: Array<[string, number]> = [
          ["up", 4],
          ["down", 2],
          ["left", 3],
          ["right", 1],
        ];
        const legalActions = canMove
          ? dirPairs.filter(([, code]) => Boolean(canMove(code))).map(([name]) => name)
          : ["up", "down", "left", "right"];
        const validActions = legalActions.length > 0 ? legalActions : ["up", "down", "left", "right"];

        const action = await this.loaded.predict({
          engine: ctrl,
          rawFeatures: raw,
          validActions,
        });

        if (action && action !== "none") {
          ctrl.dispatchAction(action);
        }

        if (this.onStep) {
          this.onStep({
            ...raw,
            time: Date.now() - this.startTime,
            action,
            score: ctrl.getScore(),
            crashed: ctrl.isGameOver(),
          });
        }
      } catch {
        // Ignore single frame inference error
      } finally {
        this.isBusy = false;
      }
    }, 60);
  }

  stop(): void {
    this.active = false;
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
  }

  isRunning(): boolean {
    return this.active;
  }
}
