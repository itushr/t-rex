import { useEffect, type RefObject } from "react";
import type { WasmGameInstance } from "@/components/modules/gameTypes";
import type {
  InputAction,
  KeyboardBinding,
  LifecycleCommand,
  MouseBinding,
} from "@/components/modules/inputTypes";

function runLifecycle(game: WasmGameInstance, command: LifecycleCommand): void {
  const status = game.lifecycle.status();
  switch (command) {
    case "start":
      game.lifecycle.start();
      break;
    case "pause":
      game.lifecycle.pause();
      break;
    case "resume":
      game.lifecycle.resume();
      break;
    case "restart":
      game.lifecycle.restart();
      break;
    case "togglePause":
      if (status === "playing") game.lifecycle.pause();
      else if (status === "paused") game.lifecycle.resume();
      break;
  }
}

function pressAction(game: WasmGameInstance, action: InputAction): void {
  const status = game.lifecycle.status();
  if (action.lifecycle) {
    if (action.when && !action.when.includes(status)) return;
    runLifecycle(game, action.lifecycle);
    return;
  }
  if (!action.control) return;
  if (status === "game_over" && action.onGameOver === "restart") {
    game.lifecycle.restart();
    return;
  }
  if (status === "paused" && action.onPaused === "resume") {
    game.lifecycle.resume();
    return;
  }
  game.controls.action(action.control, true);
}

function releaseAction(game: WasmGameInstance, action: InputAction): void {
  if (!action.control) return;
  if (action.mode === "hold") {
    game.controls.action(action.control, false);
    return;
  }
  if (action.release) {
    game.controls.action(action.release, true);
  }
}

export function useSection4Controls({
  gameRef,
  canvasRef,
  keyboardBindings = [],
  mouseBindings = [],
  disabled = false,
}: {
  gameRef: RefObject<WasmGameInstance | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  keyboardBindings?: readonly KeyboardBinding[];
  mouseBindings?: readonly MouseBinding[];
  disabled?: boolean;
}) {
  useEffect(() => {
    if (disabled || !keyboardBindings.length) return;
    const codeMap = new Map<string, KeyboardBinding>();
    for (const b of keyboardBindings) {
      for (const code of b.codes) codeMap.set(code, b);
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      const b = codeMap.get(e.code);
      if (!b) return;
      if (b.preventDefault !== false) e.preventDefault();
      if (e.repeat) return;
      const g = gameRef.current;
      if (g) pressAction(g, b);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const b = codeMap.get(e.code);
      if (!b) return;
      const g = gameRef.current;
      if (g) releaseAction(g, b);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [gameRef, keyboardBindings, disabled]);

  useEffect(() => {
    const el = canvasRef.current;
    if (disabled || !el || !mouseBindings.length) return;

    const btnMap = new Map<number, MouseBinding>();
    for (const b of mouseBindings) {
      for (const btn of b.buttons) btnMap.set(btn, b);
    }

    const onMouseDown = (e: MouseEvent) => {
      const b = btnMap.get(e.button);
      if (!b) return;
      e.preventDefault();
      const g = gameRef.current;
      if (g) pressAction(g, b);
    };

    const onMouseUp = (e: MouseEvent) => {
      const b = btnMap.get(e.button);
      if (!b) return;
      const g = gameRef.current;
      if (g) releaseAction(g, b);
    };

    const onContextMenu = (e: MouseEvent) => {
      if (btnMap.has(2)) e.preventDefault();
    };

    el.addEventListener("mousedown", onMouseDown);
    window.addEventListener("mouseup", onMouseUp);
    el.addEventListener("contextmenu", onContextMenu);
    return () => {
      el.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("mouseup", onMouseUp);
      el.removeEventListener("contextmenu", onContextMenu);
    };
  }, [gameRef, canvasRef, mouseBindings, disabled]);
}
