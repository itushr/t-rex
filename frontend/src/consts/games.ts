import type { PlayGameConfig, WasmGameInstance } from "../modules/play/types";

function createWasmLoader<T extends { default: () => Promise<unknown> }>(
  importer: () => Promise<T>,
  factory: (mod: T) => WasmGameInstance
): () => Promise<WasmGameInstance> {
  let initPromise: Promise<T> | null = null;
  return async () => {
    if (!initPromise) {
      initPromise = importer()
        .then(async (mod) => {
          await mod.default();
          return mod;
        })
        .catch((err) => {
          initPromise = null;
          throw err;
        });
    }
    const mod = await initPromise;
    return factory(mod);
  };
}

export const PLAY_GAMES: PlayGameConfig[] = [
  {
    id: "t-rex",
    aliases: ["trex", "dino"],
    name: "Chrome Dino T-Rex",
    load: createWasmLoader(
      () => import("../wasm/t-rex/t-rex"),
      (mod) => mod.createTrexGame() as WasmGameInstance
    ),
    defaultSettings: {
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
          target: {
            type: "control",
            control: "jump",
            mode: "trigger",
            releaseControl: "releaseJump",
            whenGameOver: "restart",
            whenPaused: "resume",
          },
        },
        {
          codes: ["ArrowDown", "KeyS"],
          target: {
            type: "control",
            control: "duck",
            mode: "hold",
          },
        },
        {
          codes: ["Enter"],
          target: {
            type: "lifecycle",
            command: "start",
            onlyWhenStatus: ["waiting", "game_over"],
          },
        },
        {
          codes: ["KeyP"],
          target: {
            type: "lifecycle",
            command: "togglePause",
          },
        },
        {
          codes: ["KeyR"],
          target: {
            type: "lifecycle",
            command: "restart",
          },
        },
      ],
      mouse: [
        {
          buttons: [0],
          target: {
            type: "control",
            control: "jump",
            mode: "trigger",
            releaseControl: "releaseJump",
            whenGameOver: "restart",
            whenPaused: "resume",
          },
        },
        {
          buttons: [2],
          target: {
            type: "control",
            control: "duck",
            mode: "hold",
          },
        },
      ],
      touch: [
        {
          gesture: "tap",
          zone: "any",
          target: {
            type: "control",
            control: "jump",
            mode: "trigger",
            releaseControl: "releaseJump",
            whenGameOver: "restart",
            whenPaused: "resume",
          },
        },
        {
          gesture: "swipe-down",
          zone: "any",
          target: {
            type: "control",
            control: "duck",
            mode: "hold",
          },
        },
      ],
    },
  },
];

export function getPlayGame(rawId?: string): PlayGameConfig | undefined {
  const key = (rawId ?? "").trim().toLowerCase();
  if (!key) return undefined;
  return PLAY_GAMES.find(
    (g) => g.id === key || g.aliases?.some((alias) => alias.toLowerCase() === key)
  );
}
