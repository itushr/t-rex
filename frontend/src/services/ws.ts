import { wsUrl } from "../config/api";
import { useAuthStore } from "../stores/authStore";

export type WsStatus = "disconnected" | "connecting" | "connected";

export interface WsServerMessage<T = unknown> {
  type: string;
  id?: string;
  payload: T;
}

export interface WsConnectOptions {
  path?: string;
  /** Attach current auth token as `?token=` query param (default `true`). */
  includeAuth?: boolean;
  /** Connection handshake timeout in ms (default `10000`). */
  timeoutMs?: number;
}

export type WsMessageHandler<T = unknown> = (msg: WsServerMessage<T>) => void;
export type WsStatusListener = (status: WsStatus) => void;

interface PendingRequest {
  resolve: (msg: WsServerMessage<any>) => void;
  reject: (err: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

/**
 * On-demand WebSocket client. Does NOT connect automatically — callers explicitly
 * invoke `connect()` and `disconnect()` when needed.
 */
export class WsClient {
  private socket: WebSocket | null = null;
  private status: WsStatus = "disconnected";
  private connectionId: string | null = null;
  private connectPromise: Promise<void> | null = null;
  private listeners = new Map<string, Set<WsMessageHandler<any>>>();
  private statusListeners = new Set<WsStatusListener>();
  private pending = new Map<string, PendingRequest>();
  private reqCounter = 0;

  getStatus(): WsStatus {
    return this.status;
  }

  getConnectionId(): string | null {
    return this.connectionId;
  }

  isConnected(): boolean {
    return this.status === "connected" && this.socket?.readyState === WebSocket.OPEN;
  }

  connect(options: WsConnectOptions = {}): Promise<void> {
    if (this.isConnected()) return Promise.resolve();
    if (this.connectPromise) return this.connectPromise;

    const { path = "/api/ws", includeAuth = true, timeoutMs = 10_000 } = options;
    const token = includeAuth ? useAuthStore.getState().token : null;
    const url = wsUrl(path, token);

    this.setStatus("connecting");

    this.connectPromise = new Promise<void>((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(url);
      this.socket = ws;

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        this.connectPromise = null;
        try {
          ws.close();
        } catch {
          // ignore close errors
        }
        if (this.socket === ws) {
          this.socket = null;
          this.setStatus("disconnected");
        }
        reject(new Error("WebSocket connection timed out"));
      }, timeoutMs);

      ws.onopen = () => {
        if (this.socket !== ws) {
          // Disconnect was called while still connecting; close cleanly now that it's open.
          clearTimeout(timer);
          try {
            ws.close(1000, "Client disconnect");
          } catch {
            // ignore
          }
          return;
        }
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.connectPromise = null;
        this.setStatus("connected");
        resolve();
      };

      ws.onmessage = (event) => {
        if (typeof event.data !== "string") return;
        let parsed: WsServerMessage;
        try {
          parsed = JSON.parse(event.data) as WsServerMessage;
        } catch {
          return;
        }
        if (!parsed || typeof parsed.type !== "string") return;

        if (
          parsed.type === "connected" &&
          parsed.payload &&
          typeof parsed.payload === "object" &&
          "connection_id" in parsed.payload &&
          typeof (parsed.payload as { connection_id?: unknown }).connection_id === "string"
        ) {
          this.connectionId = (parsed.payload as { connection_id: string }).connection_id;
        }

        if (parsed.id && this.pending.has(parsed.id)) {
          const entry = this.pending.get(parsed.id)!;
          this.pending.delete(parsed.id);
          clearTimeout(entry.timer);
          if (parsed.type === "error") {
            const detail =
              parsed.payload && typeof parsed.payload === "object" && "detail" in parsed.payload
                ? String((parsed.payload as { detail?: unknown }).detail ?? "WebSocket error")
                : "WebSocket error";
            entry.reject(new Error(detail));
          } else {
            entry.resolve(parsed);
          }
        }

        this.emit(parsed.type, parsed);
        this.emit("*", parsed);
      };

      ws.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.connectPromise = null;
        if (this.socket === ws) {
          this.socket = null;
          this.setStatus("disconnected");
        }
        reject(new Error("WebSocket connection failed"));
      };

      ws.onclose = () => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          this.connectPromise = null;
          reject(new Error("WebSocket closed before opening"));
        }
        if (this.socket === ws) {
          this.socket = null;
          this.connectionId = null;
          this.setStatus("disconnected");
          this.rejectAllPending("WebSocket disconnected");
        }
      };
    });

    return this.connectPromise;
  }

  disconnect(code = 1000, reason = "Client disconnect"): void {
    const ws = this.socket;
    this.socket = null;
    this.connectionId = null;
    this.connectPromise = null;
    this.setStatus("disconnected");
    this.rejectAllPending("WebSocket disconnected");

    if (!ws) return;
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.close(code, reason);
      } catch {
        // ignore close errors
      }
    }
    // If ws.readyState === WebSocket.CONNECTING, ws.onopen sees `this.socket !== ws`
    // and closes gracefully once the handshake completes without console errors.
  }

  send(type: string, payload: unknown = {}, id?: string): boolean {
    if (!this.isConnected() || !this.socket) return false;
    try {
      const envelope = id ? { type, id, payload } : { type, payload };
      this.socket.send(JSON.stringify(envelope));
      return true;
    } catch {
      return false;
    }
  }

  request<T = unknown>(
    type: string,
    payload: unknown = {},
    timeoutMs = 15_000
  ): Promise<WsServerMessage<T>> {
    if (!this.isConnected() || !this.socket) {
      return Promise.reject(new Error("WebSocket is not connected"));
    }

    const id = `req_${++this.reqCounter}_${Date.now().toString(36)}`;
    return new Promise<WsServerMessage<T>>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`WebSocket request '${type}' timed out`));
      }, timeoutMs);

      this.pending.set(id, { resolve, reject, timer });
      if (!this.send(type, payload, id)) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(new Error("Failed to send WebSocket message"));
      }
    });
  }

  on<T = unknown>(type: string, handler: WsMessageHandler<T>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(handler as WsMessageHandler<any>);
    return () => {
      set?.delete(handler as WsMessageHandler<any>);
      if (set && set.size === 0) {
        this.listeners.delete(type);
      }
    };
  }

  onStatus(listener: WsStatusListener): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private emit(type: string, msg: WsServerMessage): void {
    const set = this.listeners.get(type);
    if (!set) return;
    for (const handler of set) {
      try {
        handler(msg);
      } catch (err) {
        console.error(`WebSocket listener error for '${type}':`, err);
      }
    }
  }

  private setStatus(next: WsStatus): void {
    if (this.status === next) return;
    this.status = next;
    for (const listener of this.statusListeners) {
      listener(next);
    }
  }

  private rejectAllPending(reason: string): void {
    for (const [id, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
      this.pending.delete(id);
    }
  }
}

/** Shared lazily-connected WebSocket client (remains disconnected until `connect()` is called). */
export const wsClient = new WsClient();
