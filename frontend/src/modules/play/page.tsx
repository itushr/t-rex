import { useRef } from "react";
import { useParams } from "react-router";
import { NotFound } from "../../pages/NotFound";
import { GameCanvas } from "./GameCanvas";
import { resolveGame } from "./gameLoader";
import { KeyboardController } from "./KeyboardController";
import { MouseController } from "./MouseController";
import { TouchController } from "./TouchController";
import { usePlayGame } from "./usePlayGame";

export function PlayPage() {
  const { gameId } = useParams();
  const config = resolveGame(gameId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { gameRef, missing } = usePlayGame(config, canvasRef);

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
