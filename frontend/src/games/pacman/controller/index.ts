import { PacmanAction } from "../constants";

export interface PacmanController {
  play: () => void;
  pause: () => void;
  resume: () => void;
  restart: () => void;
  moveUp: () => void;
  moveDown: () => void;
  moveLeft: () => void;
  moveRight: () => void;
  dispatchAction: (action: PacmanAction | string) => void;
}

export function createPacmanController(): PacmanController {
  const getWin = () => (typeof window !== "undefined" ? (window as any) : {});

  const startOrMove = (direction?: number) => {
    const win = getWin();
    if (typeof win.startPacmanDirectly === "function") {
      win.startPacmanDirectly(direction);
    } else if (typeof win.movePacman === "function") {
      win.movePacman(direction);
    }
  };

  return {
    play: () => {
      const win = getWin();
      if (win.GAMEOVER) {
        if (typeof win.initGame === "function") win.initGame(true);
        startOrMove();
      } else if (win.PAUSE) {
        if (typeof win.resumeGame === "function") win.resumeGame();
      } else {
        startOrMove();
      }
    },
    pause: () => {
      const win = getWin();
      if (typeof win.pauseGame === "function") win.pauseGame();
    },
    resume: () => {
      const win = getWin();
      if (typeof win.resumeGame === "function") win.resumeGame();
    },
    restart: () => {
      const win = getWin();
      if (typeof win.initGame === "function") win.initGame(true);
      startOrMove();
    },
    moveUp: () => startOrMove(4),
    moveDown: () => startOrMove(2),
    moveLeft: () => startOrMove(3),
    moveRight: () => startOrMove(1),
    dispatchAction: (action: PacmanAction | string) => {
      const act = String(action).toLowerCase().trim();
      if (act === "up") startOrMove(4);
      else if (act === "down") startOrMove(2);
      else if (act === "left") startOrMove(3);
      else if (act === "right") startOrMove(1);
      // "none": maintain current course or do nothing
    },
  };
}
