interface ScheduledTask {
  id: number;
  kind: "timeout" | "interval" | "raf";
  runAt: number;
  intervalMs: number;
  fn: ((...args: any[]) => any) | string;
  args: any[];
}

export interface VirtualClockSandbox {
  window: any;
  document: Document;
  now: () => number;
  advance: (dtMs: number) => void;
  evalScript: (code: string) => void;
  clearTimers: () => void;
  destroy: () => void;
}

const NOOP = () => {};

function createNoop2DContext(canvas: HTMLCanvasElement) {
  const state: Record<string, any> = {
    canvas,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "10px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    measureText: () => ({ width: 0 }),
    createImageData: (w = 1, h = 1) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
    }),
    getImageData: (_x = 0, _y = 0, w = 1, h = 1) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4),
    }),
    getLineDash: () => [],
  };

  return new Proxy(state, {
    get(target, prop) {
      if (typeof prop === "string" && prop in target) return target[prop];
      return NOOP;
    },
    set(target, prop, value) {
      target[prop as string] = value;
      return true;
    },
  });
}

/**
 * Runs untouched legacy browser games inside a hidden same-origin iframe with
 * no-op 2D canvas rendering and a deterministic virtual clock.
 */
export function createVirtualClockSandbox(bodyHtml: string): VirtualClockSandbox {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  Object.assign(iframe.style, {
    position: "fixed",
    left: "-9999px",
    top: "-9999px",
    width: "800px",
    height: "600px",
    border: "0",
    visibility: "hidden",
    pointerEvents: "none",
    opacity: "0",
  });
  document.body.appendChild(iframe);

  const win = iframe.contentWindow as any;
  const doc = iframe.contentDocument as Document;
  if (!win || !doc) {
    iframe.remove();
    throw new Error("Failed to initialize headless sandbox iframe");
  }

  doc.open();
  doc.write(`<!doctype html><html><body style="margin:0;padding:0;">${bodyHtml}</body></html>`);
  doc.close();

  try {
    Object.defineProperty(doc, "hidden", { value: false, configurable: true });
    Object.defineProperty(doc, "visibilityState", { value: "visible", configurable: true });
  } catch {
    // Ignore read-only document visibility overrides on strict browsers
  }

  let nowMs = 1000;
  let nextId = 1;
  const tasks = new Map<number, ScheduledTask>();

  const RealDate = win.Date;
  const baseEpoch = RealDate.now();
  function FakeDate(this: any, ...args: any[]) {
    if (!(this instanceof FakeDate)) {
      return new RealDate(baseEpoch + nowMs).toString();
    }
    if (args.length === 0) {
      return new RealDate(baseEpoch + nowMs);
    }
    return new (RealDate as any)(...args);
  }
  FakeDate.now = () => baseEpoch + nowMs;
  FakeDate.UTC = RealDate.UTC.bind(RealDate);
  FakeDate.parse = RealDate.parse.bind(RealDate);
  FakeDate.prototype = RealDate.prototype;
  win.Date = FakeDate;

  try {
    Object.defineProperty(win.performance, "now", {
      value: () => nowMs,
      configurable: true,
    });
  } catch {
    win.performance.now = () => nowMs;
  }

  const cancelTask = (id: any) => {
    const num = Number(id);
    if (Number.isFinite(num)) tasks.delete(num);
  };

  win.setTimeout = (fn: any, delay = 0, ...args: any[]) => {
    const id = nextId++;
    const wait = Math.max(0, Number(delay) || 0);
    tasks.set(id, { id, kind: "timeout", runAt: nowMs + wait, intervalMs: 0, fn, args });
    return id;
  };
  win.clearTimeout = cancelTask;

  win.setInterval = (fn: any, delay = 16, ...args: any[]) => {
    const id = nextId++;
    const interval = Math.max(1, Number(delay) || 1);
    tasks.set(id, { id, kind: "interval", runAt: nowMs + interval, intervalMs: interval, fn, args });
    return id;
  };
  win.clearInterval = cancelTask;

  win.requestAnimationFrame = (cb: (t: number) => void) => {
    const id = nextId++;
    tasks.set(id, {
      id,
      kind: "raf",
      runAt: nowMs + 1000 / 60,
      intervalMs: 0,
      fn: cb,
      args: [],
    });
    return id;
  };
  win.cancelAnimationFrame = cancelTask;

  // Disable audio and vibration inside background simulations
  try {
    win.AudioContext = undefined;
    win.webkitAudioContext = undefined;
  } catch {
    // Ignore non-writable AudioContext
  }
  if (win.navigator && "vibrate" in win.navigator) {
    try {
      win.navigator.vibrate = () => false;
    } catch {
      // Ignore read-only vibrate
    }
  }

  const origGetContext = win.HTMLCanvasElement.prototype.getContext;
  win.HTMLCanvasElement.prototype.getContext = function (type: string, ...args: any[]) {
    if (type === "2d") {
      return createNoop2DContext(this);
    }
    return origGetContext.apply(this, [type, ...args] as any);
  };

  const invoke = (task: ScheduledTask) => {
    try {
      if (typeof task.fn === "function") {
        if (task.kind === "raf") task.fn(nowMs);
        else task.fn(...task.args);
      } else if (typeof task.fn === "string") {
        win.eval(task.fn);
      }
    } catch (err) {
      console.error("Sandbox timer error:", err);
    }
  };

  const advance = (dtMs: number) => {
    const target = nowMs + Math.max(0, dtMs);
    let guard = 0;
    while (tasks.size > 0 && guard++ < 10000) {
      let nextTask: ScheduledTask | null = null;
      for (const task of tasks.values()) {
        if (task.runAt <= target && (!nextTask || task.runAt < nextTask.runAt || (task.runAt === nextTask.runAt && task.id < nextTask.id))) {
          nextTask = task;
        }
      }
      if (!nextTask) break;
      nowMs = nextTask.runAt;
      if (nextTask.kind === "interval") {
        nextTask.runAt = nowMs + nextTask.intervalMs;
      } else {
        tasks.delete(nextTask.id);
      }
      invoke(nextTask);
    }
    nowMs = target;
  };

  return {
    window: win,
    document: doc,
    now: () => nowMs,
    advance,
    evalScript: (code: string) => {
      win.eval(code);
    },
    clearTimers: () => {
      tasks.clear();
    },
    destroy: () => {
      tasks.clear();
      try {
        win.destroyPacmanGame?.();
        win.Runner?.instance_?.stop?.();
      } catch {
        // Ignore teardown errors
      }
      iframe.remove();
    },
  };
}
