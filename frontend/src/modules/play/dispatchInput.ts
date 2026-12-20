import type { InputTarget, LifecycleCommand, WasmGameInstance } from "./types";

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

export function dispatchInputPress(game: WasmGameInstance, target: InputTarget): void {
  const status = game.lifecycle.status();

  if (target.type === "lifecycle") {
    if (target.onlyWhenStatus && !target.onlyWhenStatus.includes(status)) return;
    runLifecycleCommand(game, target.command);
    return;
  }

  if (status === "game_over" && target.whenGameOver === "restart") {
    game.lifecycle.restart();
    return;
  }

  if (status === "paused" && target.whenPaused === "resume") {
    game.lifecycle.resume();
    return;
  }

  game.controls.action(target.control, true);
}

export function dispatchInputRelease(game: WasmGameInstance, target: InputTarget): void {
  if (target.type !== "control") return;

  if (target.mode === "hold") {
    game.controls.action(target.control, false);
    return;
  }

  if (target.releaseControl) {
    game.controls.action(target.releaseControl, true);
  }
}
