import { PACMAN_FEATURES } from "./recorder/features";
import { getSupervisedModelIds } from "../../constants/models";

export const PACMAN_VALID_ACTIONS = ["none", "up", "down", "left", "right"] as const;
export type PacmanAction = (typeof PACMAN_VALID_ACTIONS)[number];

export const PACMAN_SUPPORTED_MODELS: string[] = getSupervisedModelIds();

export const PACMAN_NUMERIC_FEATURES = [
  "pacman_tile_x",
  "pacman_tile_y",
  "pacman_dir",
  "can_move_up",
  "can_move_down",
  "can_move_left",
  "can_move_right",
  "tile_up_type",
  "tile_down_type",
  "tile_left_type",
  "tile_right_type",
  "closest_ghost_dist",
  "closest_ghost_state",
  "closest_ghost_dx",
  "closest_ghost_dy",
  "blinky_dist",
  "pinky_dist",
  "inky_dist",
  "clyde_dist",
  "nearest_egg_dist",
  "nearest_egg_dx",
  "nearest_egg_dy",
  "nearest_energizer_dist",
  "pellets_remaining",
  "pacman_x",
  "pacman_y",
] as const;

export const PACMAN_CATEGORICAL_FEATURES = [] as const;

export const PACMAN_FEATURE_CONFIGS = PACMAN_FEATURES.map((f) => ({
  key: f.id,
  label: f.label,
  group: f.category.toLowerCase().replace(/\s+/g, "_"),
}));

export const PACMAN_DEFAULT_FEATURES = [
  "pacman_tile_x",
  "pacman_tile_y",
  "pacman_dir",
  "can_move_up",
  "can_move_down",
  "can_move_left",
  "can_move_right",
  "closest_ghost_dist",
  "closest_ghost_state",
  "nearest_egg_dist",
  "nearest_egg_dx",
  "nearest_egg_dy",
];

export { PACMAN_FEATURES };
