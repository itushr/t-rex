import { PACMAN_FEATURES } from "./recorder/features";
import { getSupervisedModelIds } from "../../constants/models";

export const PACMAN_VALID_ACTIONS = ["none", "up", "down", "left", "right"] as const;
export type PacmanAction = (typeof PACMAN_VALID_ACTIONS)[number];

export const PACMAN_SUPPORTED_MODELS: string[] = getSupervisedModelIds();

export const PACMAN_NUMERIC_FEATURES = PACMAN_FEATURES.map((f) => f.id);

export const PACMAN_CATEGORICAL_FEATURES = [] as const;

export const PACMAN_FEATURE_CONFIGS = PACMAN_FEATURES.map((f) => ({
  key: f.id,
  label: f.label,
  group: f.category.toLowerCase().replace(/\s+/g, "_"),
}));

export const PACMAN_DEFAULT_FEATURES = PACMAN_FEATURES.map((f) => f.id);

export { PACMAN_FEATURES };
