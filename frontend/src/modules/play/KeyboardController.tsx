import { useEffect, type RefObject } from "react";
import { dispatchInputPress, dispatchInputRelease } from "./dispatchInput";
import type { KeyboardBinding, WasmGameInstance } from "./types";

interface KeyboardControllerProps {
  gameRef: RefObject<WasmGameInstance | null>;
  bindings?: KeyboardBinding[];
}

export function KeyboardController({ gameRef, bindings = [] }: KeyboardControllerProps) {
  useEffect(() => {
    if (!bindings.length) return;

    const codeToBinding = new Map<string, KeyboardBinding>();
    for (const binding of bindings) {
      for (const code of binding.codes) {
        codeToBinding.set(code, binding);
      }
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const binding = codeToBinding.get(e.code);
      if (!binding) return;

      if (binding.preventDefault !== false) e.preventDefault();
      if (e.repeat) return;

      const game = gameRef.current;
      if (!game) return;
      dispatchInputPress(game, binding.target);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const binding = codeToBinding.get(e.code);
      if (!binding) return;

      const game = gameRef.current;
      if (!game) return;
      dispatchInputRelease(game, binding.target);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [gameRef, bindings]);

  return null;
}
