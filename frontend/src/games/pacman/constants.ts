import { FeatureOption } from "../../types/train";

export const PACMAN_VALID_ACTIONS = ["none", "up", "down", "left", "right"] as const;
export type PacmanAction = (typeof PACMAN_VALID_ACTIONS)[number];

export const PACMAN_SUPPORTED_MODELS: string[] = [];

export const PACMAN_NUMERIC_FEATURES = [
  "pacman_x",
  "pacman_y",
  "pacman_dir",
  "blinky_dist",
  "pinky_dist",
  "inky_dist",
  "clyde_dist",
  "closest_ghost_dist",
] as const;

export const PACMAN_CATEGORICAL_FEATURES = [] as const;

export const PACMAN_FEATURE_CONFIGS = [
  { key: "pacman_x", label: "Pac-Man X", group: "pacman" },
  { key: "pacman_y", label: "Pac-Man Y", group: "pacman" },
  { key: "pacman_dir", label: "Pac-Man Direction", group: "pacman" },
  { key: "closest_ghost_dist", label: "Closest Ghost Distance", group: "ghosts" },
] as const;

export const PACMAN_FEATURES: FeatureOption[] = [
  { id: "pacman_x", label: "Pac-Man X", desc: "Current horizontal position of Pac-Man", category: "Pac-Man State" },
  { id: "pacman_y", label: "Pac-Man Y", desc: "Current vertical position of Pac-Man", category: "Pac-Man State" },
  { id: "pacman_dir", label: "Pac-Man Direction", desc: "Direction Pac-Man is moving", category: "Pac-Man State" },
  { id: "closest_ghost_dist", label: "Closest Ghost Distance", desc: "Euclidean distance to closest ghost", category: "Ghost State" },
];
