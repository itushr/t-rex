export interface ReplayTransition {
  stateVec: number[];
  actionIdx: number;
  reward: number;
  nextStateVec: number[];
  nextValidMask: boolean[];
  done: boolean;
}

export class ReplayBuffer {
  private buffer: ReplayTransition[] = [];
  private cursor = 0;
  private episodeTail: number[] = [];
  public capacity: number;

  constructor(capacity = 5000) {
    this.capacity = Math.max(64, capacity);
  }

  get size(): number {
    return this.buffer.length;
  }

  add(item: ReplayTransition): void {
    let idx: number;
    if (this.buffer.length < this.capacity) {
      idx = this.buffer.length;
      this.buffer.push(item);
    } else {
      idx = this.cursor;
      this.buffer[idx] = item;
      this.cursor = (this.cursor + 1) % this.capacity;
    }

    if (item.done) {
      this.episodeTail = [];
    } else {
      this.episodeTail.push(idx);
      if (this.episodeTail.length > 6) {
        this.episodeTail.shift();
      }
    }
  }

  /**
   * Propagates discounted terminal penalty back over the final tail transitions of
   * an episode so frame-based games assign credit rapidly without waiting dozens of tries.
   */
  applyTerminalShaping(terminalPenalty: number, gamma: number): void {
    const n = this.episodeTail.length;
    for (let i = 0; i < n; i++) {
      const idx = this.episodeTail[n - 1 - i];
      const entry = this.buffer[idx];
      if (!entry || entry.done) continue;
      const shaped = terminalPenalty * Math.pow(gamma, i + 1);
      entry.reward = Number((entry.reward + shaped).toFixed(4));
      if (i === 0) {
        entry.done = true;
      }
    }
    this.episodeTail = [];
  }

  sample(batchSize: number): ReplayTransition[] {
    const count = Math.min(batchSize, this.buffer.length);
    const out = new Array<ReplayTransition>(count);
    for (let i = 0; i < count; i++) {
      const randIdx = Math.floor(Math.random() * this.buffer.length);
      out[i] = this.buffer[randIdx];
    }
    return out;
  }

  resize(newCapacity: number): void {
    const cap = Math.max(64, newCapacity);
    if (cap === this.capacity) return;
    if (this.buffer.length > cap) {
      this.buffer = this.buffer.slice(this.buffer.length - cap);
    }
    this.capacity = cap;
    this.cursor = this.buffer.length % this.capacity;
    this.episodeTail = [];
  }

  clear(): void {
    this.buffer = [];
    this.cursor = 0;
    this.episodeTail = [];
  }
}
