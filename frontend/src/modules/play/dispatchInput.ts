import type { WasmGameInstance } from "../../components/modules/gameTypes";
import type { InputAction, LifecycleCommand } from "../../components/modules/inputTypes";

function runLifecycleCommand(game: WasmGameInstance, command: LifecycleCommand): void {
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

export function dispatchInputPress(game: WasmGameInstance, action: InputAction): void {
  const status = game.lifecycle.status();

  if (action.lifecycle) {
    if (action.when && !action.when.includes(status)) return;
    runLifecycleCommand(game, action.lifecycle);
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

export function dispatchInputRelease(game: WasmGameInstance, action: InputAction): void {
  if (!action.control) return;

  if (action.mode === "hold") {
    game.controls.action(action.control, false);
    return;
  }

  if (action.release) {
    game.controls.action(action.release, true);
  }
}
