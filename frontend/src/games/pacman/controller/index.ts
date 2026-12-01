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
  isPlaying: () => boolean;
  isPaused: () => boolean;
  isDead: () => boolean;
  isGameOver: () => boolean;
  getScore: () => number;
}

export function createPacmanController(): PacmanController {
  const getWin = () => (typeof window !== "undefined" ? (window as any) : {});

  const sendDirection = (direction: number) => {
    const win = getWin();
    if (win.PAUSE || win.GAMEOVER || win.PACMAN_DEAD || win.LOCK) return;
    if (typeof win.movePacman === "function") {
      win.movePacman(direction);
    }
  };

  return {
    play: () => {
      const win = getWin();
      if (win.GAMEOVER) {
        if (typeof win.initGame === "function") win.initGame(true);
        if (typeof win.go === "function") win.go();
      } else if (win.PAUSE) {
        if (typeof win.resumeGame === "function") win.resumeGame();
      } else if (win.LOCK && !win.PACMAN_DEAD) {
        if (typeof win.go === "function") win.go();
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
      if (typeof win.go === "function") win.go();
    },
    moveUp: () => sendDirection(4),
    moveDown: () => sendDirection(2),
    moveLeft: () => sendDirection(3),
    moveRight: () => sendDirection(1),
    dispatchAction: (action: PacmanAction | string) => {
      const act = String(action).toLowerCase().trim();
      if (act === "up") sendDirection(4);
      else if (act === "down") sendDirection(2);
      else if (act === "left") sendDirection(3);
      else if (act === "right") sendDirection(1);
    },
    isPlaying: () => {
      const win = getWin();
      return Boolean(!win.PAUSE && !win.GAMEOVER && !win.PACMAN_DEAD && !win.LOCK);
    },
    isPaused: () => Boolean(getWin().PAUSE),
    isDead: () => Boolean(getWin().PACMAN_DEAD),
    isGameOver: () => Boolean(getWin().GAMEOVER),
    getScore: () => Number(getWin().SCORE || 0),
  };
}
