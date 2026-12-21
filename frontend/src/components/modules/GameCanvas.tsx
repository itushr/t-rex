import type { RefObject } from "react";
import type { ModuleCanvasConfig } from "./gameTypes";

interface GameCanvasProps {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  config?: ModuleCanvasConfig;
}

export function GameCanvas({ canvasRef, config }: GameCanvasProps) {
  const invertClass = config?.invertClass;

  return (
    <>
      {invertClass && (
        <style>{`.${invertClass} { filter: invert(100%); background-color: #000; }`}</style>
      )}
      <canvas
        ref={canvasRef}
        className="fixed inset-0 w-screen h-screen block select-none touch-none outline-none"
        style={{
          backgroundColor: config?.background ?? "#f7f7f7",
          imageRendering: config?.pixelated ? "pixelated" : "auto",
        }}
      />
    </>
  );
}
