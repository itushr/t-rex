import * as ort from "onnxruntime-web";
import { authFetch } from "../../../services/guestAuth";
import { extractCurrentPacmanFeatures, PacmanFeatureSample } from "../recorder";
import { extractPacmanRLState, serializePacmanState } from "../rl";
import { createPacmanController, PacmanController } from "../controller";

ort.env.wasm.wasmPaths = "/ort/";

export interface PacmanAutoplayStep extends PacmanFeatureSample {
  time: number;
  action: string;
  score: number;
  crashed: boolean;
}

export class OnnxPacmanAutoplay {
  private session: ort.InferenceSession | null = null;
  private qTable: Record<string, Record<string, number>> | null = null;
  private features: string[] = [];
  private intervalId: number | null = null;
  private active = false;
  private isBusy = false;
  private startTime = 0;
  private fallbackController: PacmanController | null = null;
  public onStep?: (step: PacmanAutoplayStep) => void;

  async init(modelName: string, isPrivate = false): Promise<boolean> {
    try {
      const pfx = isPrivate ? "/api/private/onnx/models" : "/api/onnx/models";
      const metaRes = isPrivate
        ? await authFetch(`${pfx}/${modelName}/meta`)
        : await fetch(`${pfx}/${modelName}/meta`);
      if (!metaRes.ok) return false;
      const meta = await metaRes.json();
      this.features = meta.features || [];

      if (meta.model_type === "q_table") {
        this.qTable = meta.q_table || {};
        return true;
      }

      const modelRes = isPrivate
        ? await authFetch(`${pfx}/${modelName}`)
        : await fetch(`${pfx}/${modelName}`);
      if (!modelRes.ok) return false;
      this.session = await ort.InferenceSession.create(await modelRes.arrayBuffer());
      return true;
    } catch {
      return false;
    }
  }

  start(controllerGetter: () => PacmanController | null): void {
    if (this.active || (!this.session && !this.qTable)) return;
    this.active = true;
    this.startTime = Date.now();

    this.intervalId = window.setInterval(async () => {
      const rawCtrl = controllerGetter?.();
      const ctrl = rawCtrl && typeof rawCtrl.dispatchAction === "function"
        ? rawCtrl
        : (this.fallbackController ??= createPacmanController());

      if ((!this.session && !this.qTable) || this.isBusy) return;
      if (!ctrl.isPlaying()) return;

      this.isBusy = true;
      try {
        const raw = extractCurrentPacmanFeatures();
        let action = "none";

        if (this.qTable) {
          const rlState = extractPacmanRLState();
          const qvals = this.qTable[serializePacmanState(rlState)];
          if (qvals) {
            let maxQ = -Infinity;
            for (const [a, q] of Object.entries(qvals)) {
              if (q > maxQ) {
                maxQ = q;
                action = a;
              }
            }
          }
        } else if (this.session) {
          const vec = new Float32Array(this.features.map((f) => Number((raw as any)[f] ?? 0.0)));
          const tensor = new ort.Tensor("float32", vec, [1, vec.length]);
          const results = await this.session.run({ [this.session.inputNames[0]]: tensor });
          action = String(results[this.session.outputNames[0]].data[0]).toLowerCase();
        }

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
