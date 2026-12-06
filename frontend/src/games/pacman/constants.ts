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

export const PACMAN_DEFAULT_FEATURES = [
  "pacman_x",
  "pacman_y",
  "pacman_dir_up",
  "pacman_dir_down",
  "pacman_dir_left",
  "pacman_dir_right",
  "adj_up_wall",
  "adj_down_wall",
  "adj_left_wall",
  "adj_right_wall",
  "adj_up_pellet",
  "adj_down_pellet",
  "adj_left_pellet",
  "adj_right_pellet",
  "target_pellet_dx",
  "target_pellet_dy",
  "target_pellet_distance",
  "blinky_dx",
  "blinky_dy",
  "blinky_distance",
  "blinky_vulnerable",
];

export { PACMAN_FEATURES };
