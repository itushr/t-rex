import { useEffect, type RefObject } from "react";
import { dispatchInputPress, dispatchInputRelease } from "./dispatchInput";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { MouseBinding } from "../../components/modules/inputTypes";

interface MouseControllerProps {
  gameRef: RefObject<WasmGameInstance | null>;
  surfaceRef: RefObject<HTMLElement | null>;
  bindings?: readonly MouseBinding[];
}

export function MouseController({ gameRef, surfaceRef, bindings = [] }: MouseControllerProps) {
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || !bindings.length) return;

    const buttonToBinding = new Map<number, MouseBinding>();
    for (const binding of bindings) {
      for (const btn of binding.buttons) {
        buttonToBinding.set(btn, binding);
      }
    }

    const activeButtons = new Set<number>();

    const onMouseDown = (e: MouseEvent) => {
      const binding = buttonToBinding.get(e.button);
      if (!binding) return;

      if (binding.preventDefault !== false) e.preventDefault();
      const game = gameRef.current;
      if (!game) return;

      activeButtons.add(e.button);
      dispatchInputPress(game, binding);
    };

    const onMouseUp = (e: MouseEvent) => {
      if (!activeButtons.has(e.button)) return;
      activeButtons.delete(e.button);

      const binding = buttonToBinding.get(e.button);
      const game = gameRef.current;
      if (!binding || !game) return;
      dispatchInputRelease(game, binding);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (buttonToBinding.has(2)) e.preventDefault();
    };

    surface.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    surface.addEventListener("contextmenu", onContextMenu);
    return () => {
      surface.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      surface.removeEventListener("contextmenu", onContextMenu);
    };
  }, [gameRef, surfaceRef, bindings]);

  return null;
}
