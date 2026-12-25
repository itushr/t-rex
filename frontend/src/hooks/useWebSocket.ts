import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  wsClient,
  type WsClient,
  type WsConnectOptions,
  type WsMessageHandler,
  type WsServerMessage,
  type WsStatus,
} from "../services/ws";

interface UseWebSocketOptions {
  /** Custom WsClient instance; defaults to the shared `wsClient`. */
  client?: WsClient;
  /** Disconnect automatically when the component unmounts (default `false`). */
  disconnectOnUnmount?: boolean;
}

/**
 * React hook for on-demand WebSocket control.
 * Never auto-connects on mount — call `connect()` and `disconnect()` explicitly.
 */
export function useWebSocket(options: UseWebSocketOptions = {}) {
  const client = options.client ?? wsClient;
  const disconnectOnUnmount = options.disconnectOnUnmount ?? false;

  const status: WsStatus = useSyncExternalStore(
    useCallback((cb) => client.onStatus(cb), [client]),
    useCallback(() => client.getStatus(), [client]),
    () => "disconnected"
  );

  useEffect(() => {
    if (!disconnectOnUnmount) return;
    return () => {
      client.disconnect();
    };
  }, [client, disconnectOnUnmount]);

  const connect = useCallback(
    (connectOpts?: WsConnectOptions) => client.connect(connectOpts),
    [client]
  );

  const disconnect = useCallback(
    (code?: number, reason?: string) => client.disconnect(code, reason),
    [client]
  );

  const send = useCallback(
    (type: string, payload?: unknown, id?: string) => client.send(type, payload, id),
    [client]
  );

  const request = useCallback(
    <T = unknown,>(type: string, payload?: unknown, timeoutMs?: number): Promise<WsServerMessage<T>> =>
      client.request<T>(type, payload, timeoutMs),
    [client]
  );

  const on = useCallback(
    <T = unknown,>(type: string, handler: WsMessageHandler<T>) => client.on<T>(type, handler),
    [client]
  );

  return {
    status,
    isConnected: status === "connected",
    connect,
    disconnect,
    send,
    request,
    on,
  };
}
