import { FlappyEngine } from "../game/flappyEngine";
import { extractFlappyFeatures } from "../adapter";
import { extractFlappyRLState, serializeFlappyState } from "../rl/state";
import { loadModelPredictor, type LoadedModelPredictor } from "../../../services/modelPredictor";

export interface FlappyAutoplayStep {
  time: number; bird_y: number; bird_vy: number; pipe1_dist: number;
  pipe1_top: number; pipe1_bottom: number; action: string; score: number; crashed: boolean;
}

export class OnnxFlappyAutoplay {
  private loaded: LoadedModelPredictor | null = null;
  private intervalId: number | null = null;
  private active = false; private isBusy = false;
  private startTime = 0;
  public onStep?: (step: FlappyAutoplayStep) => void;

  async init(modelName: string, isPrivate = false): Promise<boolean> {
    this.loaded = await loadModelPredictor(modelName, isPrivate, {
      extractRLState: (engine) => extractFlappyRLState(engine),
      serializeRLState: serializeFlappyState,
    });
    return Boolean(this.loaded);
  }

  start(engineGetter: () => FlappyEngine | null): void {
    if (this.active || !this.loaded) return;
    this.active = true; this.startTime = Date.now();
    this.intervalId = window.setInterval(async () => {
      const engine = engineGetter();
      if (!engine || !this.loaded || this.isBusy) return;
      if (!engine.state.started || engine.state.paused || engine.state.over) return;

      this.isBusy = true;
      try {
        const raw = extractFlappyFeatures(engine);
        const action = await this.loaded.predict({ engine, rawFeatures: raw });
        if (action === "jump") engine.jump();
        if (this.onStep) {
          this.onStep({
            time: Number(((Date.now() - this.startTime) / 1000).toFixed(2)),
            bird_y: raw.bird_y, bird_vy: raw.bird_vy, pipe1_dist: raw.pipe1_dist,
            pipe1_top: raw.pipe1_top, pipe1_bottom: raw.pipe1_bottom,
            action, score: engine.state.score, crashed: engine.state.over,
          });
        }
      } catch { /* drop */ } finally { this.isBusy = false; }
    }, 45);
  }

  stop(): void {
    this.active = false;
    if (this.intervalId !== null) { clearInterval(this.intervalId); this.intervalId = null; }
  }
}
