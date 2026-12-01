import { ComponentType, lazy, LazyExoticComponent, RefObject } from "react";
import { GameAdapter, GameStatus } from "../games/types";
import { FeatureOption } from "../types/train";
import { trexAdapter, TREX_FEATURES, useDinoRL, OnnxDinoAutoplay } from "../games/t-rex";
import { flappyAdapter, FLAPPY_FEATURES, useFlappyRL, OnnxFlappyAutoplay } from "../games/flappy-bird";
import { pacmanAdapter, PACMAN_FEATURES, PACMAN_DEFAULT_FEATURES, OnnxPacmanAutoplay, usePacmanRL } from "../games/pacman";

export interface GameDefinition {
  id: string; name: string; thumbnail: string; description: string; icon?: string;
  isAvailable: boolean; hasSound: boolean; hasRecorder: boolean; hasController: boolean;
  aliases?: string[]; availableModels: string[] | null; supportedModels: string[];
  default_model: string; default_features: string[];
  gameComponent?: LazyExoticComponent<ComponentType<any>> | ComponentType<any>;
  adapter: GameAdapter<any>; features: FeatureOption[];
  useRL: (engineRef: RefObject<any>, gameStatus: GameStatus, restart: () => void) => any;
  createAutoplay: () => any;
}

export const SUPPORTED_GAMES: GameDefinition[] = [
  {
    id: "t-rex", name: "T-Rex", thumbnail: "/dino.svg",
    description: "Classic offline browser runner obstacle avoidance game",
    icon: "dino", isAvailable: true, hasSound: true, hasRecorder: true, hasController: true,
    aliases: ["trex", "dino", "Chrome T-Rex Runner"], availableModels: ["decision_tree", "random_forest", "q_learning"],
    supportedModels: ["decision_tree", "random_forest", "q_learning"],
    default_model: "decision_tree",
    default_features: ["obstacle1_x", "obstacle1_y", "obstacle1_size", "obstacle1_type", "speed", "time_to_impact"],
    gameComponent: lazy(() => import("../games/t-rex/game")), adapter: trexAdapter, features: TREX_FEATURES,
    useRL: (_ref, status, restart) => useDinoRL(status, restart),
    createAutoplay: () => new OnnxDinoAutoplay(),
  },
  {
    id: "flappy-bird", name: "Flappy Bird", thumbnail: "/games/flappy-bird/flappybird.png",
    description: "Classic flapping bird pipe navigation game",
    icon: "bird", isAvailable: true, hasSound: true, hasRecorder: true, hasController: true,
    aliases: ["flappybird", "flappy-brird"], availableModels: ["decision_tree", "random_forest", "q_learning"],
    supportedModels: ["decision_tree", "random_forest", "q_learning"],
    default_model: "decision_tree",
    default_features: ["bird_y", "bird_vy", "pipe1_dist", "pipe1_top", "pipe1_bottom"],
    gameComponent: lazy(() => import("../games/flappy-bird/game")), adapter: flappyAdapter, features: FLAPPY_FEATURES,
    useRL: (ref, status, restart) => useFlappyRL(ref, status, restart),
    createAutoplay: () => new OnnxFlappyAutoplay(),
  },
  {
    id: "pacman",
    name: "Pac-Man",
    thumbnail: "/games/pacman/preview.png",
    description: "Classic arcade maze navigation and ghost avoidance game",
    icon: "ghost",
    isAvailable: true,
    hasSound: true,
    hasRecorder: true,
    hasController: true,
    aliases: ["pacman", "pac-man"],
    availableModels: ["decision_tree", "random_forest", "q_learning"],
    supportedModels: ["decision_tree", "random_forest", "q_learning"],
    default_model: "decision_tree",
    default_features: PACMAN_DEFAULT_FEATURES,
    gameComponent: lazy(() => import("../games/pacman/game")),
    adapter: pacmanAdapter,
    features: PACMAN_FEATURES,
    useRL: (ref, status, restart) => usePacmanRL(ref, status, restart),
    createAutoplay: () => new OnnxPacmanAutoplay(),
  },
];

export const DEFAULT_GAME_ID = SUPPORTED_GAMES[0]?.id || "";

export function normalizeGameId(id?: string): string {
  if (!id) return DEFAULT_GAME_ID;
  const match = SUPPORTED_GAMES.find((g) => g.id === id || g.aliases?.includes(id));
  return match ? match.id : id;
}

export function getGameDefinition(id: string): GameDefinition | undefined {
  return SUPPORTED_GAMES.find((g) => g.id === id || g.aliases?.includes(id));
}

export function isValidGameId(id: string): boolean {
  return SUPPORTED_GAMES.some((g) => (g.id === id || g.aliases?.includes(id)) && g.isAvailable);
}
