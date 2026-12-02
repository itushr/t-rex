import { extractFeatureVector, readObstacles } from "../recorder/featureExtractor";
import { extractDinoRLState, serializeDinoState } from "../rl/state";
import { loadModelPredictor, type LoadedModelPredictor } from "../../../services/modelPredictor";

export interface AutoplayStep {
  time: number; speed: number; jumping: boolean; ducking: boolean;
  obs1: { type: string; x: number; y: number; size: number };
  obs2: { type: string; x: number; y: number; size: number };
  action: string; time_to_impact: number; crashed: boolean;
}

export class OnnxDinoAutoplay {
  private loaded: LoadedModelPredictor | null = null;
  private intervalId: number | null = null;
  private active = false; private isBusy = false;
  private startTime = 0; private pausedTime = 0; private lastPause = 0;
  public onStep?: (step: AutoplayStep) => void;

  async init(modelName: string, isPrivate = false): Promise<boolean> {
    this.loaded = await loadModelPredictor(modelName, isPrivate, {
      extractRLState: (runner) => extractDinoRLState(runner),
      serializeRLState: serializeDinoState,
    });
    return Boolean(this.loaded);
  }

  start(): void {
    if (this.active || !this.loaded) return;
    this.active = true; this.startTime = Date.now();
    this.intervalId = window.setInterval(async () => {
      const runner = (window as any).Runner?.instance_;
      if (!runner?.tRex || !this.loaded || this.isBusy) return;
      if (!runner.playing || runner.paused || runner.crashed) {
        if (runner.paused && !this.lastPause) this.lastPause = Date.now();
        return;
      }
      if (this.lastPause) { this.pausedTime += Date.now() - this.lastPause; this.lastPause = 0; }
      this.isBusy = true;
      try {
        const vec = this.loaded.features.length > 0
          ? extractFeatureVector(runner, this.loaded.features)
          : undefined;
        const action = await this.loaded.predict({ engine: runner, featureVector: vec });
        this.act(runner, action);
        if (this.onStep) {
          const [obs1, obs2] = readObstacles(runner), spd = Number(runner.currentSpeed) || 0;
          this.onStep({
            time: Number(((Date.now() - this.startTime - this.pausedTime) / 1000).toFixed(2)),
            speed: spd, jumping: Boolean(runner.tRex?.jumping), ducking: Boolean(runner.tRex?.ducking),
            obs1, obs2, action, time_to_impact: obs1.x > 0 && spd > 0 ? Number((obs1.x / spd).toFixed(3)) : -1,
            crashed: Boolean(runner.crashed),
          });
        }
      } catch { /* drop */ } finally { this.isBusy = false; }
    }, 10);
  }

  private act(runner: any, action: string): void {
    if (!runner?.tRex) return;
    const rex = runner.tRex;
    if (action === "jump") {
      if (rex.ducking && typeof rex.setDuck === "function") rex.setDuck(false);
      if (!rex.jumping && typeof rex.startJump === "function") {
        rex.startJump(runner.currentSpeed);
        runner.playSound?.(runner.soundFx?.BUTTON_PRESS || "BUTTON_PRESS");
      }
    } else if (action === "duck") {
      if (!rex.ducking && !rex.jumping && typeof rex.setDuck === "function") rex.setDuck(true);
    } else if (!this.loaded?.isRL && rex.ducking && typeof rex.setDuck === "function") {
      rex.setDuck(false);
    }
  }

  stop(): void {
    this.active = false; this.pausedTime = 0; this.lastPause = 0;
    if (this.intervalId !== null) { clearInterval(this.intervalId); this.intervalId = null; }
  }
}
