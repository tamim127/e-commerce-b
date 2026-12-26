"use client";

import { useEffect, useRef, useState } from "react";
import type { Socket } from "socket.io-client";
import { IS_DEMO } from "@/config/app-mode";
import type { TrackedOrderDto } from "@/lib/api/dto";
import { onSessionEvent } from "@/stores/session-events";

/**
 * One Socket.IO connection per tab to the API's live-update gateway (backend/src/modules/courier/realtime.gateway.ts),
 * through the same-origin /api/v1 proxy (so the session cookie goes along and CSP stays `connect-src 'self'`).
 * Loaded on demand: pages that never follow an order do not download the client.
 */
const REALTIME_PATH = "/api/v1/realtime";
let socketPromise: Promise<Socket> | null = null;

export function realtimeSocket(): Promise<Socket> | null {
  if (IS_DEMO || typeof window === "undefined") return null;
  socketPromise ??= import("socket.io-client").then(({ io }) =>
    // No trailing slash: Next 308-redirects "/api/v1/realtime/", which breaks the handshake.
    io({
      path: REALTIME_PATH,
      addTrailingSlash: false,
      withCredentials: true,
      reconnectionDelay: 2_000,
      reconnectionDelayMax: 30_000,
    }),
  );
  return socketPromise;
}

/**
 * Sign-in / sign-out changes who the socket is: reconnect the SAME socket (a new handshake carries the new cookie).
 * Components keep their listeners and re-subscribe on "connect"; replacing the socket would leave them on a dead one.
 */
export function resetRealtime(): void {
  void socketPromise?.then((s) => {
    s.disconnect();
    s.connect();
  });
}

// Who the socket is (customer, staff, nobody) is fixed at the handshake: reconnect after the session changes.
if (typeof window !== "undefined") onSessionEvent(() => resetRealtime());

type Ack =
  | { ok: true; view: TrackedOrderDto }
  | { ok: false; error: string; retryAfter?: number };

/**
 * Follows one order live. `phone` is the proof for guests (same as the tracking form); a signed-in owner passes none.
 * `onView` gets the fresh public tracking view on subscribe and on every change. Returns whether updates are live.
 */
export function useLiveOrder(
  orderNumber: string | null,
  phone: string | undefined,
  onView: (view: TrackedOrderDto) => void,
): boolean {
  const [live, setLive] = useState(false);
  const callback = useRef(onView);
  useEffect(() => {
    callback.current = onView;
  });

  useEffect(() => {
    const pending = orderNumber ? realtimeSocket() : null;
    if (!pending || !orderNumber) return;
    let socket: Socket | null = null;
    let stopped = false;
    const wanted = orderNumber.toUpperCase();
    const subscribe = () => {
      socket
        ?.timeout(10_000)
        .emitWithAck("track:subscribe", {
          orderNumber,
          ...(phone ? { phone } : {}),
        })
        .then((ack: Ack) => {
          if (stopped) return;
          setLive(ack.ok);
          if (ack.ok) callback.current(ack.view);
        })
        .catch(() => !stopped && setLive(false));
    };
    const onUpdate = (view: TrackedOrderDto) => {
      if (view?.orderNumber?.toUpperCase() === wanted) callback.current(view);
    };
    const onDown = () => setLive(false);
    void pending.then((s) => {
      if (stopped) return;
      socket = s;
      s.on("connect", subscribe);
      s.on("disconnect", onDown);
      s.on("track:update", onUpdate);
      if (s.connected) subscribe();
    });
    return () => {
      stopped = true;
      setLive(false);
      if (socket) {
        socket.off("connect", subscribe);
        socket.off("disconnect", onDown);
        socket.off("track:update", onUpdate);
        if (socket.connected) socket.emit("track:unsubscribe", { orderNumber });
      }
    };
  }, [orderNumber, phone]);

  return live;
}

/** Staff: called with the order number whenever any order's parcel changes (the staff room is joined by cookie). */
export function useStaffShipmentUpdates(
  onChange: (orderNumber: string) => void,
  enabled = true,
): boolean {
  const [connected, setConnected] = useState(false);
  const callback = useRef(onChange);
  useEffect(() => {
    callback.current = onChange;
  });

  useEffect(() => {
    const pending = enabled ? realtimeSocket() : null;
    if (!pending) return;
    let socket: Socket | null = null;
    let stopped = false;
    const onUpdate = (e: { orderNumber?: string }) => {
      if (typeof e?.orderNumber === "string") callback.current(e.orderNumber);
    };
    const up = () => setConnected(true);
    const down = () => setConnected(false);
    void pending.then((s) => {
      if (stopped) return;
      socket = s;
      s.on("shipment:update", onUpdate);
      s.on("connect", up);
      s.on("disconnect", down);
      setConnected(s.connected);
    });
    return () => {
      stopped = true;
      socket?.off("shipment:update", onUpdate);
      socket?.off("connect", up);
      socket?.off("disconnect", down);
    };
  }, [enabled]);

  return connected;
}
