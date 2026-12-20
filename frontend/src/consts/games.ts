export const GAMES = {
  "t-rex": {
    id: "t-rex",
    name: "Chrome Dino T-Rex",
    aliases: ["trex", "dino"],
    wasm: {
      module: () => import("../wasm/t-rex/t-rex"),
      factory: "createTrexGame",
    },
    settings: {
      rendering: true,
      sound: true,
      speed: 1.0,
      cactus: true,
      bird: true,
      nightMode: true,
    },
    canvas: {
      background: "#f7f7f7",
      pixelated: true,
      invertClass: "inverted",
    },
    controls: {
      keyboard: [
        {
          codes: ["Space", "ArrowUp", "KeyW"],
          control: "jump",
          mode: "trigger",
          release: "releaseJump",
          onGameOver: "restart",
          onPaused: "resume",
        },
        {
          codes: ["ArrowDown", "KeyS"],
          control: "duck",
          mode: "hold",
        },
        {
          codes: ["Enter"],
          lifecycle: "start",
          when: ["waiting", "game_over"],
        },
        {
          codes: ["KeyP"],
          lifecycle: "togglePause",
        },
        {
          codes: ["KeyR"],
          lifecycle: "restart",
        },
      ],
      mouse: [
        {
          buttons: [0],
          control: "jump",
          mode: "trigger",
          release: "releaseJump",
          onGameOver: "restart",
          onPaused: "resume",
        },
        {
          buttons: [2],
          control: "duck",
          mode: "hold",
        },
      ],
      touch: [
        {
          gesture: "tap",
          zone: "any",
          control: "jump",
          mode: "trigger",
          release: "releaseJump",
          onGameOver: "restart",
          onPaused: "resume",
        },
        {
          gesture: "swipe-down",
          zone: "any",
          control: "duck",
          mode: "hold",
        },
      ],
    },
  },
} as const;
