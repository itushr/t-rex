import { useRef } from "react";
import { useParams } from "react-router";
import { GameCanvas } from "../../components/modules/GameCanvas";
import { resolveGame } from "../../components/modules/gameLoader";
import { useWasmGame } from "../../components/modules/useWasmGame";
import { NotFound } from "../../pages/NotFound";
import { KeyboardController } from "./KeyboardController";
import { MouseController } from "./MouseController";
import { TouchController } from "./TouchController";

export function PlayPage() {
  const { gameId } = useParams();
  const config = resolveGame(gameId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { gameRef, missing } = useWasmGame(config, canvasRef);

  if (!config || missing) return <NotFound />;

  return (
    <>
      <GameCanvas canvasRef={canvasRef} config={config.canvas} />
      <KeyboardController gameRef={gameRef} bindings={config.controls.keyboard} />
      <MouseController
        gameRef={gameRef}
        surfaceRef={canvasRef}
        bindings={config.controls.mouse}
      />
      <TouchController
        gameRef={gameRef}
        surfaceRef={canvasRef}
        bindings={config.controls.touch}
      />
    </>
  );
}

export default PlayPage;
