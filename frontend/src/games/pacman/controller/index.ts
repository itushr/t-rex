import { PacmanAction } from "../constants";

export interface PacmanController {
  moveUp: () => void;
  moveDown: () => void;
  moveLeft: () => void;
  moveRight: () => void;
  restart: () => void;
  pause: () => void;
  resume: () => void;
  dispatchAction: (action: PacmanAction) => void;
}

export function createPacmanController(engine: any): PacmanController {
  return {
    moveUp: () => engine?.setDirection(4),
    moveDown: () => engine?.setDirection(2),
    moveLeft: () => engine?.setDirection(3),
    moveRight: () => engine?.setDirection(1),
    restart: () => engine?.restart(),
    pause: () => engine?.pause(),
    resume: () => engine?.resume(),
    dispatchAction: (action: PacmanAction) => {
      if (action === "up") engine?.setDirection(4);
      else if (action === "down") engine?.setDirection(2);
      else if (action === "left") engine?.setDirection(3);
      else if (action === "right") engine?.setDirection(1);
    },
  };
}
