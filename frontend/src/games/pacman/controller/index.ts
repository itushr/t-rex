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

export function createPacmanController(): PacmanController {
  const getWin = () => (typeof window !== "undefined" ? (window as any) : {});
  return {
    moveUp: () => {
      const win = getWin();
      if (typeof win.startPacmanDirectly === "function") win.startPacmanDirectly(4);
      else if (typeof win.movePacman === "function") win.movePacman(4);
    },
    moveDown: () => {
      const win = getWin();
      if (typeof win.startPacmanDirectly === "function") win.startPacmanDirectly(2);
      else if (typeof win.movePacman === "function") win.movePacman(2);
    },
    moveLeft: () => {
      const win = getWin();
      if (typeof win.startPacmanDirectly === "function") win.startPacmanDirectly(3);
      else if (typeof win.movePacman === "function") win.movePacman(3);
    },
    moveRight: () => {
      const win = getWin();
      if (typeof win.startPacmanDirectly === "function") win.startPacmanDirectly(1);
      else if (typeof win.movePacman === "function") win.movePacman(1);
    },
    restart: () => {
      const win = getWin();
      if (typeof win.initGame === "function") win.initGame(true);
    },
    pause: () => {
      const win = getWin();
      if (typeof win.pauseGame === "function") win.pauseGame();
    },
    resume: () => {
      const win = getWin();
      if (typeof win.resumeGame === "function") win.resumeGame();
    },
    dispatchAction: (action: PacmanAction) => {
      const win = getWin();
      const fn = typeof win.startPacmanDirectly === "function" ? win.startPacmanDirectly : win.movePacman;
      if (!fn) return;
      if (action === "up") fn(4);
      else if (action === "down") fn(2);
      else if (action === "left") fn(3);
      else if (action === "right") fn(1);
    },
  };
}
