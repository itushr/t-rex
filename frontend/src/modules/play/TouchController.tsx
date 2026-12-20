import { useEffect, type RefObject } from "react";
import { dispatchInputPress, dispatchInputRelease } from "./dispatchInput";
import type { TouchBinding, TouchGesture, TouchZone, WasmGameInstance } from "./types";

interface TouchControllerProps {
  gameRef: RefObject<WasmGameInstance | null>;
  surfaceRef: RefObject<HTMLElement | null>;
  bindings?: TouchBinding[];
}

const SWIPE_THRESHOLD_PX = 28;

function matchesZone(touch: Touch, rect: DOMRect, zone: TouchZone = "any"): boolean {
  if (zone === "any" || rect.width <= 0 || rect.height <= 0) return true;
  const rx = (touch.clientX - rect.left) / rect.width;
  const ry = (touch.clientY - rect.top) / rect.height;
  switch (zone) {
    case "left":
      return rx < 0.5;
    case "right":
      return rx >= 0.5;
    case "top":
      return ry < 0.5;
    case "bottom":
      return ry >= 0.5;
  }
}

export function TouchController({ gameRef, surfaceRef, bindings = [] }: TouchControllerProps) {
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || !bindings.length) return;

    const tracked = new Map<
      number,
      { startX: number; startY: number; swiped: boolean; active: TouchBinding[] }
    >();

    const onTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      const game = gameRef.current;
      if (!game) return;
      const rect = surface.getBoundingClientRect();

      for (const touch of Array.from(e.changedTouches)) {
        const matched = bindings.filter(
          (b) => (b.gesture === "tap" || b.gesture === "hold") && matchesZone(touch, rect, b.zone)
        );
        for (const binding of matched) {
          dispatchInputPress(game, binding.target);
        }
        tracked.set(touch.identifier, {
          startX: touch.clientX,
          startY: touch.clientY,
          swiped: false,
          active: matched,
        });
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault();
      const game = gameRef.current;
      if (!game) return;
      const rect = surface.getBoundingClientRect();

      for (const touch of Array.from(e.changedTouches)) {
        const state = tracked.get(touch.identifier);
        if (!state || state.swiped) continue;

        const dx = touch.clientX - state.startX;
        const dy = touch.clientY - state.startY;
        if (Math.hypot(dx, dy) < SWIPE_THRESHOLD_PX) continue;

        const gesture: TouchGesture =
          Math.abs(dx) > Math.abs(dy)
            ? dx > 0
              ? "swipe-right"
              : "swipe-left"
            : dy > 0
              ? "swipe-down"
              : "swipe-up";

        state.swiped = true;
        const matched = bindings.filter(
          (b) => b.gesture === gesture && matchesZone(touch, rect, b.zone)
        );
        for (const binding of matched) {
          dispatchInputPress(game, binding.target);
          state.active.push(binding);
        }
      }
    };

    const releaseTouches = (e: TouchEvent) => {
      const game = gameRef.current;
      for (const touch of Array.from(e.changedTouches)) {
        const state = tracked.get(touch.identifier);
        if (!state) continue;
        tracked.delete(touch.identifier);
        if (game) {
          for (const binding of state.active) {
            dispatchInputRelease(game, binding.target);
          }
        }
      }
    };

    surface.addEventListener("touchstart", onTouchStart, { passive: false });
    surface.addEventListener("touchmove", onTouchMove, { passive: false });
    surface.addEventListener("touchend", releaseTouches, { passive: false });
    surface.addEventListener("touchcancel", releaseTouches, { passive: false });
    return () => {
      surface.removeEventListener("touchstart", onTouchStart);
      surface.removeEventListener("touchmove", onTouchMove);
      surface.removeEventListener("touchend", releaseTouches);
      surface.removeEventListener("touchcancel", releaseTouches);
    };
  }, [gameRef, surfaceRef, bindings]);

  return null;
}
