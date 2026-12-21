import { useEffect, type RefObject } from "react";
import { dispatchInputPress, dispatchInputRelease } from "./dispatchInput";
import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { KeyboardBinding } from "../../components/modules/inputTypes";

interface KeyboardControllerProps {
  gameRef: RefObject<WasmGameInstance | null>;
  bindings?: readonly KeyboardBinding[];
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
      dispatchInputPress(game, binding);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const binding = codeToBinding.get(e.code);
      if (!binding) return;

      const game = gameRef.current;
      if (!game) return;
      dispatchInputRelease(game, binding);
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
