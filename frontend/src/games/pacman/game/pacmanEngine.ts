import { pacmanSoundManager } from "../sounds";
import type { GameStatus } from "../../../game/useGameRunnerControls";

// Helpers
class Timer {
  private id: any = null;
  private started = 0;
  private remaining: number;
  private running = false;
  private callback: () => void;

  constructor(callback: () => void, delay: number) {
    this.callback = callback;
    this.remaining = delay;
    this.start();
  }

  start() {
    this.running = true;
    this.started = Date.now();
    this.id = setTimeout(this.callback, this.remaining);
  }

  resume() {
    this.running = true;
    this.started = Date.now();
    this.id = setTimeout(this.callback, this.remaining);
  }

  cancel() {
    this.running = false;
    clearTimeout(this.id);
    this.remaining = 0;
  }

  pause() {
    this.running = false;
    clearTimeout(this.id);
    this.remaining -= Date.now() - this.started;
  }
}

function oneAxe() {
  return Math.floor(Math.random() * 2 + 1);
}
function oneDirection() {
  return Math.floor(Math.random() * 4 + 1);
}
function oneDirectionX() {
  let direction = oneDirection();
  if (direction === 4 || direction === 2) direction -= 1;
  return direction;
}

export type GhostName = "blinky" | "pinky" | "inky" | "clyde";

interface GhostState {
  name: GhostName;
  x: number;
  y: number;
  direction: number;
  color: string;
  movingTimer: any;
  moving: boolean;
  bodyState: number;
  state: number; // 0: normal, 1: affraid, -1: eaten
  eatTimer: Timer | null;
  affraidTimer: Timer | null;
  affraidState: number;
  tunnel: boolean;
  ctx: CanvasRenderingContext2D | null;
}

export class PacmanEngine {
  public status: GameStatus = "paused";
  public onStatusChange?: (status: GameStatus) => void;

  // Canvases
  private boardCtx: CanvasRenderingContext2D | null = null;
  private pathsCtx: CanvasRenderingContext2D | null = null;
  private bubblesCtx: CanvasRenderingContext2D | null = null;
  private fruitsCtx: CanvasRenderingContext2D | null = null;
  private pacmanCtx: CanvasRenderingContext2D | null = null;
  private lifesCtx: CanvasRenderingContext2D | null = null;
  private levelFruitsCtx: CanvasRenderingContext2D | null = null;

  // DOM elements
  private scoreEl: HTMLElement | null = null;
  private highscoreEl: HTMLElement | null = null;
  private messageEl: HTMLElement | null = null;
  private boardEl: HTMLElement | null = null;

  // Game state
  public score = 0;
  public highscore = 0;
  public level = 1;
  public isStarted = false;
  public isPaused = false;
  public isGameOver = false;
  public isLocked = false;
  public isPacmanDead = false;

  // Paths
  private paths: string[] = [];

  // Bubbles
  private bubblesArray: string[] = [];
  private superBubbles: string[] = [];
  private bubblesCounter = 0;
  private superBubblesTimer: any = null;
  private superBubblesBlinkState = 0;

  // Fruits
  private fruitCancelTimer: any = null;
  private currentFruit: string | null = null;

  // Pacman
  public pacmanX = 276;
  public pacmanY = 416;
  public pacmanDirection = 3;
  private pacmanDirectionTry = -1;
  private pacmanDirectionTryTimer: Timer | null = null;
  private pacmanMouthState = 3;
  private pacmanMoving = false;
  private pacmanMovingTimer: any = null;
  private pacmanKillingTimer: any = null;

  // Ghosts
  private ghosts: Record<GhostName, GhostState> = {
    blinky: {
      name: "blinky",
      x: 276,
      y: 204,
      direction: 1,
      color: "#ed1b24",
      movingTimer: null,
      moving: false,
      bodyState: 0,
      state: 0,
      eatTimer: null,
      affraidTimer: null,
      affraidState: 0,
      tunnel: false,
      ctx: null,
    },
    pinky: {
      name: "pinky",
      x: 276,
      y: 258,
      direction: 2,
      color: "#feaec9",
      movingTimer: null,
      moving: false,
      bodyState: 1,
      state: 0,
      eatTimer: null,
      affraidTimer: null,
      affraidState: 0,
      tunnel: false,
      ctx: null,
    },
    inky: {
      name: "inky",
      x: 238,
      y: 258,
      direction: 3,
      color: "#4adecb",
      movingTimer: null,
      moving: false,
      bodyState: 2,
      state: 0,
      eatTimer: null,
      affraidTimer: null,
      affraidState: 0,
      tunnel: false,
      ctx: null,
    },
    clyde: {
      name: "clyde",
      x: 314,
      y: 258,
      direction: 4,
      color: "#f99c00",
      movingTimer: null,
      moving: false,
      bodyState: 3,
      state: 0,
      eatTimer: null,
      affraidTimer: null,
      affraidState: 0,
      tunnel: false,
      ctx: null,
    },
  };

  private ghostCombo = 200;
  private generalTimer: any = null;
  private timeGame = 0;
  private timeLevel = 0;
  private timeFruits = 0;

  public getGhostPositions() {
    return {
      blinky: { x: this.ghosts.blinky.x, y: this.ghosts.blinky.y, state: this.ghosts.blinky.state },
      pinky: { x: this.ghosts.pinky.x, y: this.ghosts.pinky.y, state: this.ghosts.pinky.state },
      inky: { x: this.ghosts.inky.x, y: this.ghosts.inky.y, state: this.ghosts.inky.state },
      clyde: { x: this.ghosts.clyde.x, y: this.ghosts.clyde.y, state: this.ghosts.clyde.state },
    };
  }

  constructor(container: HTMLElement) {
    this.initContexts(container);
    this.initPaths();
    this.initGameElements();
  }

  private initContexts(container: HTMLElement) {
    const getCtx = (id: string) => {
      const el = container.querySelector<HTMLCanvasElement>(`#${id}`);
      if (el) {
        el.width = 550;
        el.height = id.includes("lifes") || id.includes("level-fruits") ? 30 : 550;
        return el.getContext("2d");
      }
      return null;
    };

    this.boardCtx = getCtx("canvas-board");
    this.pathsCtx = getCtx("canvas-paths");
    this.bubblesCtx = getCtx("canvas-bubbles");
    this.fruitsCtx = getCtx("canvas-fruits");
    this.pacmanCtx = getCtx("canvas-pacman");
    this.lifesCtx = getCtx("canvas-lifes");
    this.levelFruitsCtx = getCtx("canvas-level-fruits");

    this.ghosts.blinky.ctx = getCtx("canvas-ghost-blinky");
    this.ghosts.pinky.ctx = getCtx("canvas-ghost-pinky");
    this.ghosts.inky.ctx = getCtx("canvas-ghost-inky");
    this.ghosts.clyde.ctx = getCtx("canvas-ghost-clyde");

    this.scoreEl = container.querySelector("#pacman-score span");
    this.highscoreEl = container.querySelector("#pacman-highscore span");
    this.messageEl = container.querySelector("#pacman-message");
    this.boardEl = container.querySelector("#pacman-board");
  }

  public initGameElements() {
    this.clearAllTimers();
    this.score = 0;
    this.updateScore(0);
    this.isStarted = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.isLocked = false;
    this.isPacmanDead = false;

    this.drawBoard();
    this.drawBoardDoor();
    this.initBubbles();
    this.drawBubbles();
    this.initFruits();
    this.resetPacman();
    this.drawPacman();
    this.resetGhosts();
    this.drawGhosts();

    this.drawLifes();
    this.setMessage("READY!");
    this.status = "paused";
    this.onStatusChange?.("paused");
  }

  // Starts the game directly on arrow key
  public start(direction?: number) {
    if (this.isGameOver) {
      this.initGameElements();
    }
    if (this.isStarted && !this.isPaused) {
      if (direction) {
        this.setDirection(direction);
      }
      return;
    }

    this.isStarted = true;
    this.isPaused = false;
    this.isLocked = false;
    this.clearMessage();
    this.startTimes();
    this.blinkSuperBubbles();

    pacmanSoundManager.playSirenSound();

    if (direction) {
      this.setDirection(direction);
    } else {
      this.movePacman();
    }

    this.moveGhosts();
    this.status = "playing";
    this.onStatusChange?.("playing");
  }

  public pause() {
    if (!this.isStarted || this.isPaused || this.isPacmanDead) return;
    this.isPaused = true;
    this.pausePacman();
    this.pauseGhosts();
    pacmanSoundManager.stopAllSound();
    this.setMessage("PAUSED");
    this.status = "paused";
    this.onStatusChange?.("paused");
  }

  public resume() {
    if (!this.isStarted || !this.isPaused) return;
    this.isPaused = false;
    this.clearMessage();
    this.resumePacman();
    this.resumeGhosts();
    pacmanSoundManager.playSirenSound();
    this.status = "playing";
    this.onStatusChange?.("playing");
  }

  public restart() {
    pacmanSoundManager.stopAllSound();
    this.initGameElements();
    this.start();
  }

  public destroy() {
    this.clearAllTimers();
    pacmanSoundManager.stopAllSound();
  }

  private clearAllTimers() {
    if (this.generalTimer) clearInterval(this.generalTimer);
    if (this.pacmanMovingTimer) clearInterval(this.pacmanMovingTimer);
    if (this.pacmanKillingTimer) clearInterval(this.pacmanKillingTimer);
    if (this.superBubblesTimer) clearInterval(this.superBubblesTimer);
    if (this.fruitCancelTimer) clearTimeout(this.fruitCancelTimer);
    if (this.pacmanDirectionTryTimer) this.pacmanDirectionTryTimer.cancel();

    Object.values(this.ghosts).forEach((g) => {
      if (g.movingTimer) clearInterval(g.movingTimer);
      if (g.affraidTimer) g.affraidTimer.cancel();
      if (g.eatTimer) g.eatTimer.cancel();
    });
  }

  private setMessage(m: string, isRed = false) {
    if (this.messageEl) {
      this.messageEl.innerHTML = m;
      if (isRed) this.messageEl.classList.add("red");
      else this.messageEl.classList.remove("red");
    }
  }

  private clearMessage() {
    if (this.messageEl) {
      this.messageEl.innerHTML = "";
      this.messageEl.classList.remove("red");
    }
  }

  private updateScore(s: number, type?: string) {
    this.score += s;
    if (this.scoreEl) {
      this.scoreEl.innerText = this.score === 0 ? "00" : String(this.score);
    }
    if (this.score > this.highscore) {
      this.highscore = this.score;
      if (this.highscoreEl) {
        this.highscoreEl.innerText = String(this.highscore);
      }
    }

    if (type && this.boardEl) {
      if (type === "cherry" || type === "strawberry" || type === "orange" || type === "apple" || type === "melon" || type === "galxian" || type === "bell" || type === "key") {
        const span = document.createElement("span");
        span.className = "fruits";
        span.innerText = String(s);
        span.style.top = "296px";
        span.style.left = "262px";
        this.boardEl.appendChild(span);
        setTimeout(() => span.remove(), 1000);
      } else {
        const g = this.ghosts[type as GhostName];
        if (g) {
          const span = document.createElement("span");
          span.className = "combo";
          span.innerText = String(this.ghostCombo);
          span.style.top = `${g.y - 10}px`;
          span.style.left = `${g.x - 10}px`;
          this.boardEl.appendChild(span);
          setTimeout(() => span.remove(), 800);
        }
      }
    }
  }

  // --- Paths ---
  private initPaths() {
    this.paths = [
      // CENTER
      "128,416-422,416", "30,98-518,98", "2,258-186,258", "362,258-548,258",
      "186,204-362,204", "186,310-362,310", "30,522-518,522", "238,258-314,258", "276,204-276,258",
      // LEFT
      "128,26-128,470", "30,26-244,26", "30,26-30,150", "30,150-128,150",
      "244,26-244,98", "186,204-186,364", "30,364-244,364", "244,364-244,416",
      "30,364-30,416", "30,416-70,416", "70,416-70,470", "30,470-128,470",
      "30,470-30,522", "244,150-244,204", "186,150-244,150", "186,98-186,150",
      "244,470-244,522", "186,470-244,470", "186,416-186,470",
      // RIGHT
      "422,26-422,470", "304,26-518,26", "518,26-518,150", "304,26-304,98",
      "422,150-518,150", "362,204-362,364", "304,364-518,364", "304,364-304,416",
      "518,364-518,416", "480,416-518,416", "480,416-480,470", "422,470-518,470",
      "518,470-518,522", "304,150-304,204", "304,150-362,150", "362,98-362,150",
      "304,470-304,522", "304,470-362,470", "362,416-362,470",
    ];
  }

  // --- Board Drawing ---
  private drawBoard(alternate = false) {
    const ctx = this.boardCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, 550, 550);
    ctx.strokeStyle = alternate ? "#ffffff" : "#193fff";
    ctx.lineWidth = 2;
    ctx.beginPath();

    // Outer border
    ctx.moveTo(0, 231); ctx.lineTo(97, 231); ctx.arcTo(99, 231, 99, 228, 5);
    ctx.lineTo(99, 179); ctx.arcTo(99, 176, 97, 176, 5); ctx.lineTo(12, 176);
    ctx.arcTo(1, 176, 1, 165, 12); ctx.lineTo(1, 10); ctx.arcTo(1, 1, 10, 1, 12);
    ctx.lineTo(536, 1); ctx.arcTo(547, 1, 547, 12, 12); ctx.lineTo(547, 165);
    ctx.arcTo(547, 176, 536, 176, 12); ctx.lineTo(452, 176); ctx.arcTo(449, 176, 449, 179, 5);
    ctx.lineTo(449, 228); ctx.arcTo(449, 231, 451, 231, 5); ctx.lineTo(550, 231);
    ctx.stroke();

    ctx.moveTo(0, 238); ctx.lineTo(98, 238); ctx.arcTo(106, 238, 106, 232, 12);
    ctx.lineTo(106, 179); ctx.arcTo(106, 169, 101, 169, 12); ctx.lineTo(15, 169);
    ctx.arcTo(9, 169, 9, 158, 5); ctx.lineTo(9, 15); ctx.arcTo(9, 7, 18, 7, 5);
    ctx.lineTo(259, 7); ctx.arcTo(266, 7, 266, 11, 5); ctx.lineTo(266, 73);
    ctx.arcTo(266, 75, 269, 75, 5); ctx.lineTo(277, 75); ctx.arcTo(280, 75, 280, 73, 5);
    ctx.lineTo(280, 11); ctx.arcTo(280, 7, 287, 7, 5); ctx.lineTo(531, 7);
    ctx.arcTo(539, 7, 539, 15, 5); ctx.lineTo(539, 158); ctx.arcTo(539, 169, 531, 169, 5);
    ctx.lineTo(445, 169); ctx.arcTo(440, 169, 440, 179, 12); ctx.lineTo(440, 232);
    ctx.arcTo(440, 238, 448, 238, 12); ctx.lineTo(550, 238); ctx.stroke();

    // Bottom outer
    ctx.moveTo(0, 277); ctx.lineTo(97, 277); ctx.arcTo(99, 277, 99, 280, 5);
    ctx.lineTo(99, 329); ctx.arcTo(99, 332, 97, 332, 5); ctx.lineTo(12, 332);
    ctx.arcTo(1, 332, 1, 343, 12); ctx.lineTo(1, 538); ctx.arcTo(1, 547, 10, 547, 12);
    ctx.lineTo(536, 547); ctx.arcTo(547, 547, 547, 538, 12); ctx.lineTo(547, 343);
    ctx.arcTo(547, 332, 536, 332, 12); ctx.lineTo(452, 332); ctx.arcTo(449, 332, 449, 329, 5);
    ctx.lineTo(449, 280); ctx.arcTo(449, 277, 451, 277, 5); ctx.lineTo(550, 277);
    ctx.stroke();

    // Ghost house box
    ctx.moveTo(254, 223); ctx.lineTo(207, 223); ctx.lineTo(207, 292); ctx.lineTo(342, 292);
    ctx.lineTo(342, 223); ctx.lineTo(296, 223); ctx.lineTo(296, 230); ctx.lineTo(334, 230);
    ctx.lineTo(334, 284); ctx.lineTo(214, 284); ctx.lineTo(214, 230); ctx.lineTo(254, 230);
    ctx.lineTo(254, 223); ctx.stroke();

    // Inner blocks (T shapes and rectangles)
    const drawBlock = (x: number, y: number, w: number, h: number, r = 5) => {
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
      ctx.stroke();
    };

    drawBlock(38, 38, 60, 36);
    drawBlock(448, 38, 60, 36);
    drawBlock(136, 38, 76, 36);
    drawBlock(336, 38, 76, 36);

    drawBlock(38, 110, 60, 18);
    drawBlock(448, 110, 60, 18);

    drawBlock(136, 110, 24, 118);
    drawBlock(388, 110, 24, 118);

    drawBlock(38, 382, 60, 18);
    drawBlock(448, 382, 60, 18);

    drawBlock(136, 382, 76, 18);
    drawBlock(336, 382, 76, 18);

    drawBlock(38, 436, 24, 74);
    drawBlock(486, 436, 24, 74);

    drawBlock(136, 436, 24, 74);
    drawBlock(388, 436, 24, 74);

    drawBlock(188, 436, 172, 18);
    drawBlock(188, 490, 172, 18);

    ctx.closePath();
  }

  private drawBoardDoor() {
    const ctx = this.boardCtx;
    if (!ctx) return;
    ctx.strokeStyle = "white";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(255, 226);
    ctx.lineTo(295, 226);
    ctx.stroke();
    ctx.closePath();
  }

  // --- Bubbles ---
  private initBubbles() {
    this.bubblesCounter = 0;
    this.bubblesArray = [];
    this.superBubbles = [];
  }

  private drawBubbles() {
    const ctx = this.bubblesCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, 550, 550);
    ctx.fillStyle = "#dca5be";

    const linesY = [
      26, 48, 70, 98, 124, 150, 176, 204, 230, 258,
      284, 310, 336, 364, 390, 416, 442, 470, 496, 522
    ];

    let sIdx = 0;
    linesY.forEach((y, lineIdx) => {
      for (let x = 30; x <= 518; x += 19.52) {
        const canAdd = this.canAddBubble(lineIdx, x);
        if (canAdd) {
          const isSuper = this.isSuperBubble(lineIdx, x);
          const size = isSuper ? 8 : 3.5;
          const type = isSuper ? "s" : "b";
          if (isSuper) {
            this.superBubbles[sIdx++] = `${Math.round(x)},${Math.round(y)}`;
          }
          this.bubblesCounter++;
          ctx.beginPath();
          ctx.arc(x, y, size, 0, 2 * Math.PI);
          ctx.fill();
          ctx.closePath();
          this.bubblesArray.push(`${Math.round(x)},${Math.round(y)};${type};0`);
        }
      }
    });
  }

  private canAddBubble(line: number, x: number): boolean {
    // Standard pacman bubble placement mask
    if (x > 186 && x < 362 && line >= 6 && line <= 11) return false;
    if (x < 30 || x > 518) return false;
    if (line === 0 || line === 3 || line === 15 || line === 19) return true;
    if ((x <= 34 || (x >= 126 && x <= 130) || (x >= 420 && x <= 424) || x >= 514) && line < 15) return true;
    if ((x <= 72 || x >= 476) && line > 15) return true;
    return (line % 2 === 1);
  }

  private isSuperBubble(line: number, x: number): boolean {
    return (line === 1 || line === 15) && (x < 35 || x > 510);
  }

  private blinkSuperBubbles() {
    if (this.superBubblesTimer) clearInterval(this.superBubblesTimer);
    this.superBubblesTimer = setInterval(() => {
      const ctx = this.bubblesCtx;
      if (!ctx || this.isPaused) return;
      this.superBubblesBlinkState = (this.superBubblesBlinkState + 1) % 2;

      this.superBubbles.forEach((sb) => {
        const [sx, sy] = sb.split(",").map(Number);
        // check if still un-eaten
        const entry = this.bubblesArray.find((b) => b.startsWith(`${sx},${sy}`));
        if (entry && entry.endsWith(";0")) {
          ctx.clearRect(sx - 10, sy - 10, 20, 20);
          if (this.superBubblesBlinkState === 0) {
            ctx.fillStyle = "#dca5be";
            ctx.beginPath();
            ctx.arc(sx, sy, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.closePath();
          }
        }
      });
    }, 450);
  }

  // --- Fruits ---
  private initFruits() {
    const ctx = this.fruitsCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, 550, 550);
    this.currentFruit = null;
  }

  private spawnFruit() {
    if (this.currentFruit || this.isPaused || !this.isStarted) return;
    const ctx = this.fruitsCtx;
    if (!ctx) return;
    this.currentFruit = "cherry";
    this.drawFruit(ctx, "cherry", 276, 310, 28);
    this.fruitCancelTimer = setTimeout(() => {
      this.clearFruit();
    }, 8000);
  }

  private clearFruit() {
    const ctx = this.fruitsCtx;
    if (ctx) ctx.clearRect(250, 290, 50, 40);
    this.currentFruit = null;
  }

  private drawFruit(ctx: CanvasRenderingContext2D, _type: string, x: number, y: number, _size: number) {
    ctx.fillStyle = "#ff0000";
    ctx.beginPath();
    ctx.arc(x - 5, y + 2, 7, 0, Math.PI * 2);
    ctx.arc(x + 5, y + 2, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#855529";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 5, y - 4);
    ctx.quadraticCurveTo(x, y - 12, x + 3, y - 14);
    ctx.moveTo(x + 5, y - 4);
    ctx.quadraticCurveTo(x, y - 12, x + 3, y - 14);
    ctx.stroke();
  }

  // --- Pacman ---
  public resetPacman() {
    this.stopPacman();
    this.pacmanDirection = 3;
    this.pacmanDirectionTry = -1;
    this.pacmanX = 276;
    this.pacmanY = 416;
    this.pacmanMouthState = 3;
    this.pacmanMoving = false;
    this.isPacmanDead = false;
  }

  public stopPacman() {
    if (this.pacmanMovingTimer) {
      clearInterval(this.pacmanMovingTimer);
      this.pacmanMovingTimer = null;
    }
    if (this.pacmanKillingTimer) {
      clearInterval(this.pacmanKillingTimer);
      this.pacmanKillingTimer = null;
    }
    this.pacmanMoving = false;
  }

  public pausePacman() {
    this.stopPacman();
  }

  public resumePacman() {
    this.movePacman();
  }

  public setDirection(direction: number) {
    if (this.isPaused || this.isPacmanDead || this.isLocked) return;
    if (!this.isStarted) {
      this.start(direction);
      return;
    }

    if (this.canMovePacman(direction)) {
      this.pacmanDirection = direction;
      this.pacmanDirectionTry = -1;
    } else {
      this.pacmanDirectionTry = direction;
      if (this.pacmanDirectionTryTimer) this.pacmanDirectionTryTimer.cancel();
      this.pacmanDirectionTryTimer = new Timer(() => {
        this.pacmanDirectionTry = -1;
      }, 1000);
    }

    if (!this.pacmanMoving) {
      this.movePacman();
    }
  }

  private movePacman() {
    if (this.pacmanMovingTimer) return;
    this.pacmanMoving = true;

    this.pacmanMovingTimer = setInterval(() => {
      if (this.isPaused || this.isLocked || this.isPacmanDead) return;

      if (this.pacmanDirectionTry !== -1 && this.canMovePacman(this.pacmanDirectionTry)) {
        this.pacmanDirection = this.pacmanDirectionTry;
        this.pacmanDirectionTry = -1;
        if (this.pacmanDirectionTryTimer) this.pacmanDirectionTryTimer.cancel();
      }

      if (this.canMovePacman(this.pacmanDirection)) {
        this.erasePacman();
        this.pacmanMouthState = (this.pacmanMouthState + 1) % 6;

        const step = 2;
        if (this.pacmanDirection === 1) this.pacmanX += step;
        else if (this.pacmanDirection === 2) this.pacmanY += step;
        else if (this.pacmanDirection === 3) this.pacmanX -= step;
        else if (this.pacmanDirection === 4) this.pacmanY -= step;

        // Tunnel wrapping
        if (this.pacmanX <= 2 && this.pacmanY === 258) this.pacmanX = 548;
        else if (this.pacmanX >= 548 && this.pacmanY === 258) this.pacmanX = 2;

        this.drawPacman();
        this.testBubbles();
        this.testGhosts();
        this.testFruits();
      } else {
        this.stopPacman();
      }
    }, 15);
  }

  private canMovePacman(direction: number): boolean {
    let px = this.pacmanX;
    let py = this.pacmanY;
    const step = 2;

    if (direction === 1) px += step;
    else if (direction === 2) py += step;
    else if (direction === 3) px -= step;
    else if (direction === 4) py -= step;

    // Ghost house restriction
    if (px === 276 && py === 204 && direction === 2) return false;

    // Tunnel wrap check
    if (py === 258 && (px < 30 || px > 518)) return true;

    return this.paths.some((p) => {
      const [start, end] = p.split("-");
      const [sx, sy] = start.split(",").map(Number);
      const [ex, ey] = end.split(",").map(Number);
      return px >= sx && px <= ex && py >= sy && py <= ey;
    });
  }

  private erasePacman() {
    const ctx = this.pacmanCtx;
    if (ctx) ctx.clearRect(this.pacmanX - 20, this.pacmanY - 20, 40, 40);
  }

  private drawPacman() {
    const ctx = this.pacmanCtx;
    if (!ctx) return;
    ctx.fillStyle = "#fff200";
    ctx.beginPath();

    let startAngle = 0;
    let endAngle = 2 * Math.PI;
    let lineToX = this.pacmanX;
    let lineToY = this.pacmanY;

    if (this.pacmanDirection === 1) {
      startAngle = (0.35 - this.pacmanMouthState * 0.05) * Math.PI;
      endAngle = (1.65 + this.pacmanMouthState * 0.05) * Math.PI;
      lineToX -= 8;
    } else if (this.pacmanDirection === 2) {
      startAngle = (0.85 - this.pacmanMouthState * 0.05) * Math.PI;
      endAngle = (0.15 + this.pacmanMouthState * 0.05) * Math.PI;
      lineToY -= 8;
    } else if (this.pacmanDirection === 3) {
      startAngle = (1.35 - this.pacmanMouthState * 0.05) * Math.PI;
      endAngle = (0.65 + this.pacmanMouthState * 0.05) * Math.PI;
      lineToX += 8;
    } else if (this.pacmanDirection === 4) {
      startAngle = (1.85 - this.pacmanMouthState * 0.05) * Math.PI;
      endAngle = (1.15 + this.pacmanMouthState * 0.05) * Math.PI;
      lineToY += 8;
    }

    ctx.arc(this.pacmanX, this.pacmanY, 15, startAngle, endAngle, false);
    ctx.lineTo(lineToX, lineToY);
    ctx.fill();
    ctx.closePath();
  }

  private killPacman() {
    pacmanSoundManager.playDieSound();
    this.isLocked = true;
    this.isPacmanDead = true;
    this.stopPacman();
    this.stopGhosts();

    let mouth = 3;
    this.pacmanKillingTimer = setInterval(() => {
      if (mouth > -12) {
        this.erasePacman();
        mouth--;
        const ctx = this.pacmanCtx;
        if (ctx) {
          ctx.fillStyle = "#fff200";
          ctx.beginPath();
          ctx.arc(this.pacmanX, this.pacmanY, 15, (0.35 - mouth * 0.05) * Math.PI, (1.65 + mouth * 0.05) * Math.PI, false);
          ctx.lineTo(this.pacmanX - 5, this.pacmanY);
          ctx.fill();
          ctx.closePath();
        }
      } else {
        clearInterval(this.pacmanKillingTimer);
        this.erasePacman();
        // SINGLE LIFE: Immediately game over!
        this.gameOver();
      }
    }, 70);
  }

  private gameOver() {
    this.isGameOver = true;
    this.status = "crashed";
    this.setMessage("GAME OVER", true);
    this.stopTimes();
    this.eraseGhosts();
    this.onStatusChange?.("crashed");
  }

  // --- Collision tests ---
  private testBubbles() {
    const gap = 15;
    for (let i = 0; i < this.bubblesArray.length; i++) {
      const b = this.bubblesArray[i];
      if (b.endsWith(";0")) {
        const [coord, type] = b.split(";");
        const [bx, by] = coord.split(",").map(Number);
        if (Math.abs(this.pacmanX - bx) < gap && Math.abs(this.pacmanY - by) < gap) {
          this.bubblesArray[i] = `${coord};${type};1`;
          if (this.bubblesCtx) {
            this.bubblesCtx.clearRect(bx - 10, by - 10, 20, 20);
          }
          if (type === "s") {
            this.updateScore(50);
            pacmanSoundManager.playEatPillSound();
            this.affraidGhosts();
          } else {
            this.updateScore(10);
            pacmanSoundManager.playEatingSound();
          }
          this.bubblesCounter--;
          if (this.bubblesCounter === 0) {
            this.win();
          }
          return;
        }
      }
    }
    pacmanSoundManager.stopEatingSound();
  }

  private testGhosts() {
    Object.values(this.ghosts).forEach((g) => {
      const gap = 18;
      if (Math.abs(this.pacmanX - g.x) < gap && Math.abs(this.pacmanY - g.y) < gap) {
        if (g.state === 0) {
          this.killPacman();
        } else if (g.state === 1) {
          this.eatGhost(g);
        }
      }
    });
  }

  private testFruits() {
    if (this.currentFruit) {
      if (Math.abs(this.pacmanX - 276) < 18 && Math.abs(this.pacmanY - 310) < 18) {
        pacmanSoundManager.playEatFruitSound();
        this.updateScore(100, "cherry");
        this.clearFruit();
      }
    }
  }

  private win() {
    pacmanSoundManager.stopAllSound();
    this.isLocked = true;
    this.stopPacman();
    this.stopGhosts();
    this.eraseGhosts();
    this.setMessage("LEVEL CLEAR!");
    setTimeout(() => {
      this.level++;
      this.initGameElements();
      this.start();
    }, 2000);
  }

  // --- Ghosts ---
  private resetGhosts() {
    this.stopGhosts();
    this.ghosts.blinky.x = 276; this.ghosts.blinky.y = 204; this.ghosts.blinky.direction = 1; this.ghosts.blinky.state = 0;
    this.ghosts.pinky.x = 276; this.ghosts.pinky.y = 258; this.ghosts.pinky.direction = 2; this.ghosts.pinky.state = 0;
    this.ghosts.inky.x = 238; this.ghosts.inky.y = 258; this.ghosts.inky.direction = 3; this.ghosts.inky.state = 0;
    this.ghosts.clyde.x = 314; this.ghosts.clyde.y = 258; this.ghosts.clyde.direction = 4; this.ghosts.clyde.state = 0;
    Object.values(this.ghosts).forEach((g) => {
      g.bodyState = 0;
      g.affraidState = 0;
    });
  }

  private stopGhosts() {
    Object.values(this.ghosts).forEach((g) => {
      if (g.movingTimer) clearInterval(g.movingTimer);
      g.movingTimer = null;
      g.moving = false;
      if (g.affraidTimer) g.affraidTimer.cancel();
      if (g.eatTimer) g.eatTimer.cancel();
    });
  }

  private pauseGhosts() {
    Object.values(this.ghosts).forEach((g) => {
      if (g.movingTimer) clearInterval(g.movingTimer);
      g.movingTimer = null;
      g.moving = false;
      if (g.affraidTimer) g.affraidTimer.pause();
      if (g.eatTimer) g.eatTimer.pause();
    });
  }

  private resumeGhosts() {
    Object.values(this.ghosts).forEach((g) => {
      if (g.affraidTimer) g.affraidTimer.resume();
      if (g.eatTimer) g.eatTimer.resume();
      this.moveGhost(g);
    });
  }

  private eraseGhosts() {
    Object.values(this.ghosts).forEach((g) => {
      if (g.ctx) g.ctx.clearRect(0, 0, 550, 550);
    });
  }

  private drawGhosts() {
    Object.values(this.ghosts).forEach((g) => this.drawGhost(g));
  }

  private drawGhost(g: GhostState) {
    const ctx = g.ctx;
    if (!ctx) return;
    ctx.clearRect(g.x - 20, g.y - 20, 40, 40);

    if (g.state === 0) {
      ctx.fillStyle = g.color;
    } else {
      ctx.fillStyle = g.affraidState === 1 ? "#ffffff" : "#2d3eff";
    }

    this.drawHelperGhost(ctx, g.x, g.y, g.direction, g.bodyState, g.state, g.affraidState);
  }

  private drawHelperGhost(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    d: number,
    b: number,
    s: number,
    a: number
  ) {
    if (s !== -1) {
      ctx.beginPath();
      ctx.moveTo(x - 15, y + 16);
      ctx.lineTo(x - 15, y - 2);
      ctx.bezierCurveTo(x - 15, y - 10, x - 9, y - 16, x - 1, y - 16);
      ctx.bezierCurveTo(x + 7, y - 16, x + 13, y - 10, x + 13, y - 2);
      ctx.lineTo(x + 13, y + 16);

      if (b % 2 === 0) {
        ctx.lineTo(x + 8.33, y + 10.66);
        ctx.lineTo(x + 3.66, y + 16);
        ctx.lineTo(x - 1, y + 10.66);
        ctx.lineTo(x - 5.66, y + 16);
        ctx.lineTo(x - 10.33, y + 10.66);
      } else {
        ctx.lineTo(x + 9.33, y + 10.66);
        ctx.lineTo(x + 5.66, y + 16);
        ctx.lineTo(x + 2.33, y + 10.66);
        ctx.lineTo(x - 2.33, y + 16);
        ctx.lineTo(x - 6, y + 10.66);
        ctx.lineTo(x - 9.66, y + 16);
      }
      ctx.lineTo(x - 15, y + 16);
      ctx.fill();
      ctx.closePath();
    }

    let eyesX = 0;
    let eyesY = 0;
    if (d === 4) eyesY = -5;
    else if (d === 1) eyesX = 2;
    else if (d === 2) eyesY = 5;
    else if (d === 3) eyesX = -3;

    if (s === 0 || s === -1) {
      ctx.fillStyle = "white";
      ctx.beginPath();
      ctx.arc(x - 7 + eyesX, y - 4 + eyesY, 4.5, 0, Math.PI * 2);
      ctx.arc(x + 5 + eyesX, y - 4 + eyesY, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.closePath();

      ctx.fillStyle = "#0000fa";
      ctx.beginPath();
      ctx.arc(x - 7 + eyesX * 1.5, y - 4 + eyesY * 1.5, 2.2, 0, Math.PI * 2);
      ctx.arc(x + 5 + eyesX * 1.5, y - 4 + eyesY * 1.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.closePath();
    } else {
      ctx.fillStyle = a === 1 ? "#ee2933" : "#e5bed0";
      ctx.beginPath();
      ctx.arc(x - 5, y - 3, 2, 0, Math.PI * 2);
      ctx.arc(x + 3, y - 3, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.closePath();
    }
  }

  private moveGhosts() {
    Object.values(this.ghosts).forEach((g) => this.moveGhost(g));
  }

  private moveGhost(g: GhostState) {
    if (g.movingTimer) clearInterval(g.movingTimer);
    g.moving = true;

    const speed = g.state === -1 ? 8 : g.state === 1 ? 25 : 18;
    g.movingTimer = setInterval(() => {
      if (this.isPaused || this.isLocked || this.isPacmanDead) return;

      this.chooseGhostDirection(g);

      if (this.canMoveGhost(g, g.direction)) {
        if (g.ctx) g.ctx.clearRect(g.x - 20, g.y - 20, 40, 40);
        g.bodyState = (g.bodyState + 1) % 4;

        const step = 2;
        if (g.direction === 1) g.x += step;
        else if (g.direction === 2) g.y += step;
        else if (g.direction === 3) g.x -= step;
        else if (g.direction === 4) g.y -= step;

        // Tunnel wrapping
        if (g.x <= 2 && g.y === 258) g.x = 548;
        else if (g.x >= 548 && g.y === 258) g.x = 2;

        this.drawGhost(g);

        // If eaten eyes reached home
        if (g.state === -1 && g.x === 276 && g.y === 204) {
          g.state = 0;
          this.testStateGhosts();
        }
      }
    }, speed);
  }

  private canMoveGhost(g: GhostState, direction: number): boolean {
    let gx = g.x;
    let gy = g.y;
    const step = 2;

    if (direction === 1) gx += step;
    else if (direction === 2) gy += step;
    else if (direction === 3) gx -= step;
    else if (direction === 4) gy -= step;

    // Tunnel wrap check
    if (gy === 258 && (gx < 30 || gx > 518)) return true;

    return this.paths.some((p) => {
      const [start, end] = p.split("-");
      const [sx, sy] = start.split(",").map(Number);
      const [ex, ey] = end.split(",").map(Number);
      return gx >= sx && gx <= ex && gy >= sy && gy <= ey;
    });
  }

  private chooseGhostDirection(g: GhostState) {
    const opp = (dir: number) => {
      if (dir === 1) return 3;
      if (dir === 3) return 1;
      if (dir === 2) return 4;
      return 2;
    };

    const validDirs = [1, 2, 3, 4].filter(
      (d) => d !== opp(g.direction) && this.canMoveGhost(g, d)
    );

    if (validDirs.length === 0) {
      g.direction = opp(g.direction);
      return;
    }

    if (validDirs.length === 1) {
      g.direction = validDirs[0];
      return;
    }

    let targetX = this.pacmanX;
    let targetY = this.pacmanY;

    if (g.state === 1) {
      // Scared: run away randomly
      g.direction = validDirs[Math.floor(Math.random() * validDirs.length)];
      return;
    }

    if (g.state === -1) {
      // Eaten: return home
      targetX = 276;
      targetY = 204;
    } else if (g.name === "pinky") {
      targetX += this.pacmanDirection === 1 ? 30 : this.pacmanDirection === 3 ? -30 : 0;
      targetY += this.pacmanDirection === 2 ? 30 : this.pacmanDirection === 4 ? -30 : 0;
    } else if (g.name === "clyde") {
      const dist = Math.hypot(g.x - this.pacmanX, g.y - this.pacmanY);
      if (dist < 100) {
        targetX = 30;
        targetY = 522;
      }
    }

    let bestDir = validDirs[0];
    let minDist = Infinity;
    validDirs.forEach((d) => {
      let nx = g.x + (d === 1 ? 2 : d === 3 ? -2 : 0);
      let ny = g.y + (d === 2 ? 2 : d === 4 ? -2 : 0);
      const dsq = Math.hypot(nx - targetX, ny - targetY);
      if (dsq < minDist) {
        minDist = dsq;
        bestDir = d;
      }
    });

    g.direction = bestDir;
  }

  private affraidGhosts() {
    pacmanSoundManager.playWazaSound();
    this.ghostCombo = 200;

    Object.values(this.ghosts).forEach((g) => {
      if (g.state === 0 || g.state === 1) {
        g.state = 1;
        g.affraidState = 0;
        if (g.affraidTimer) g.affraidTimer.cancel();
        g.affraidTimer = new Timer(() => {
          g.state = 0;
          g.affraidState = 0;
          this.testStateGhosts();
        }, 7000);
      }
    });
  }

  private testStateGhosts() {
    const hasScared = Object.values(this.ghosts).some((g) => g.state === 1);
    const hasEaten = Object.values(this.ghosts).some((g) => g.state === -1);
    if (hasScared) pacmanSoundManager.playWazaSound();
    else if (hasEaten) pacmanSoundManager.playGhostEatenSound();
    else pacmanSoundManager.playSirenSound();
  }

  private eatGhost(g: GhostState) {
    if (this.isLocked) return;
    pacmanSoundManager.playEatGhostSound();
    this.isLocked = true;
    if (g.affraidTimer) g.affraidTimer.cancel();

    this.updateScore(this.ghostCombo, g.name);
    this.ghostCombo *= 2;

    this.pauseGhosts();
    this.pausePacman();

    setTimeout(() => {
      g.state = -1;
      this.isLocked = false;
      this.resumeGhosts();
      this.resumePacman();
      pacmanSoundManager.playGhostEatenSound();
    }, 550);
  }

  // --- Times & Fruits Timer ---
  private startTimes() {
    if (this.generalTimer) clearInterval(this.generalTimer);
    this.generalTimer = setInterval(() => {
      if (this.isPaused || !this.isStarted || this.isPacmanDead) return;
      this.timeGame++;
      this.timeLevel++;
      this.timeFruits++;

      if (this.timeFruits === 20 || this.timeFruits === 50) {
        this.spawnFruit();
      }
    }, 1000);
  }

  private stopTimes() {
    if (this.generalTimer) {
      clearInterval(this.generalTimer);
      this.generalTimer = null;
    }
  }

  // --- Lifes: single life, no reserve lives ---
  private drawLifes() {
    const ctx = this.lifesCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, 120, 30);
    // User requested: "only one life and also lives do not increase"
    // So 0 reserve lives are drawn.
  }
}
