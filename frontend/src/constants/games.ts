import { ComponentType, lazy, LazyExoticComponent, RefObject } from "react";
import { GameAdapter } from "../games/types";
import { FeatureOption } from "../types/train";
import type { ModalTabDefinition } from "../types/modalOptions";
import type { GameConfigTabContext, GameRLEnvironment } from "../types/rl";
import {
  DEFAULT_SUPERVISED_MODEL_ID,
  getReinforcementModelIds,
  getSupervisedModelIds,
} from "./models";
import { trexAdapter, TREX_FEATURES, createDinoRLEnvironment, OnnxDinoAutoplay } from "../games/t-rex";
import { flappyAdapter, FLAPPY_FEATURES, createFlappyRLEnvironment, OnnxFlappyAutoplay } from "../games/flappy-bird";
import { pacmanAdapter, PACMAN_FEATURES, PACMAN_DEFAULT_FEATURES, OnnxPacmanAutoplay, createPacmanRLEnvironment } from "../games/pacman";
import {
  DEFAULT_PACMAN_GAME_CONFIG,
  applyPacmanGameConfig,
  getPacmanConfigTabs,
} from "../games/pacman/config/pacmanGameConfig";
import {
  getPacmanVisualizerTabs,
  subscribePacmanVisualizer,
} from "../games/pacman/visualizer/pacmanGameVisualizerTabs";

export interface GameDefinition {
  id: string; name: string; thumbnail: string; description: string; icon?: string;
  isAvailable: boolean; hasSound: boolean; hasRecorder: boolean; hasController: boolean;
  aliases?: string[]; availableModels: string[] | null; supportedModels: string[];
  default_model: string; default_features: string[];
  gameComponent?: LazyExoticComponent<ComponentType<any>> | ComponentType<any>;
  adapter: GameAdapter<any>; features: FeatureOption[];
  createRLEnvironment?: (engineRef: RefObject<any>, modelId?: string) => GameRLEnvironment<any, any>;
  defaultGameConfig?: Record<string, any>;
  getConfigTabs?: (ctx: GameConfigTabContext<any>) => ModalTabDefinition[];
  applyGameConfig?: (gameConfig: Record<string, any>, instance?: any) => void;
  getVisualizerTabs?: () => ModalTabDefinition[];
  subscribeVisualizer?: (listener: () => void) => () => void;
  createAutoplay: () => any;
}

const getAllSupportedModels = () => [...getSupervisedModelIds(), ...getReinforcementModelIds()];

export const SUPPORTED_GAMES: GameDefinition[] = [
  {
    id: "t-rex", name: "T-Rex", thumbnail: "/dino.svg",
    description: "Classic offline browser runner obstacle avoidance game",
    icon: "dino", isAvailable: true, hasSound: true, hasRecorder: true, hasController: true,
    aliases: ["trex", "dino", "Chrome T-Rex Runner"],
    get availableModels() { return getAllSupportedModels(); },
    get supportedModels() { return getAllSupportedModels(); },
    get default_model() { return DEFAULT_SUPERVISED_MODEL_ID; },
    default_features: ["obstacle1_x", "obstacle1_y", "obstacle1_size", "obstacle1_type", "speed", "time_to_impact"],
    gameComponent: lazy(() => import("../games/t-rex/game")), adapter: trexAdapter, features: TREX_FEATURES,
    createRLEnvironment: () => createDinoRLEnvironment(),
    createAutoplay: () => new OnnxDinoAutoplay(),
  },
  {
    id: "flappy-bird", name: "Flappy Bird", thumbnail: "/games/flappy-bird/flappybird.png",
    description: "Classic flapping bird pipe navigation game",
    icon: "bird", isAvailable: true, hasSound: true, hasRecorder: true, hasController: true,
    aliases: ["flappybird", "flappy-brird"],
    get availableModels() { return getAllSupportedModels(); },
    get supportedModels() { return getAllSupportedModels(); },
    get default_model() { return DEFAULT_SUPERVISED_MODEL_ID; },
    default_features: ["bird_y", "bird_vy", "pipe1_dist", "pipe1_top", "pipe1_bottom"],
    gameComponent: lazy(() => import("../games/flappy-bird/game")), adapter: flappyAdapter, features: FLAPPY_FEATURES,
    createRLEnvironment: (ref) => createFlappyRLEnvironment(ref),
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
    get availableModels() { return getAllSupportedModels(); },
    get supportedModels() { return getAllSupportedModels(); },
    get default_model() { return DEFAULT_SUPERVISED_MODEL_ID; },
    default_features: PACMAN_DEFAULT_FEATURES,
    gameComponent: lazy(() => import("../games/pacman/game")),
    adapter: pacmanAdapter,
    features: PACMAN_FEATURES,
    defaultGameConfig: DEFAULT_PACMAN_GAME_CONFIG,
    getConfigTabs: getPacmanConfigTabs,
    getVisualizerTabs: getPacmanVisualizerTabs,
    subscribeVisualizer: subscribePacmanVisualizer,
    applyGameConfig: (cfg, _instance) => applyPacmanGameConfig(cfg),
    createRLEnvironment: (ref, modelId) => createPacmanRLEnvironment(ref, modelId),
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
