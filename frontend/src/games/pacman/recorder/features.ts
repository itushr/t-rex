import { FeatureOption } from "../../../types/train";

const GHOST_NAMES = [
  { id: "blinky", label: "Blinky" },
  { id: "pinky", label: "Pinky" },
  { id: "inky", label: "Inky" },
  { id: "clyde", label: "Clyde" },
] as const;

const DIRS = [
  { id: "up", label: "Up" },
  { id: "down", label: "Down" },
  { id: "left", label: "Left" },
  { id: "right", label: "Right" },
] as const;

export const PACMAN_FEATURES: FeatureOption[] = [
  // A. Pac-Man Information (6 features)
  { id: "pacman_x", label: "Pac-Man Grid X", desc: "Normalized grid X coordinate [0, 1]", category: "Pac-Man" },
  { id: "pacman_y", label: "Pac-Man Grid Y", desc: "Normalized grid Y coordinate [0, 1]", category: "Pac-Man" },
  { id: "pacman_dir_up", label: "Pac-Man Dir Up", desc: "One-hot movement direction Up (0 or 1)", category: "Pac-Man" },
  { id: "pacman_dir_down", label: "Pac-Man Dir Down", desc: "One-hot movement direction Down (0 or 1)", category: "Pac-Man" },
  { id: "pacman_dir_left", label: "Pac-Man Dir Left", desc: "One-hot movement direction Left (0 or 1)", category: "Pac-Man" },
  { id: "pacman_dir_right", label: "Pac-Man Dir Right", desc: "One-hot movement direction Right (0 or 1)", category: "Pac-Man" },

  // B. Ghost Information (4 ghosts x 9 = 36 features)
  ...GHOST_NAMES.flatMap(({ id, label }) => [
    { id: `${id}_dx`, label: `${label} dX`, desc: `Normalized horizontal distance to ${label} [-1, 1]`, category: "Ghosts" },
    { id: `${id}_dy`, label: `${label} dY`, desc: `Normalized vertical distance to ${label} [-1, 1]`, category: "Ghosts" },
    { id: `${id}_dir_up`, label: `${label} Dir Up`, desc: `${label} moving Up (0 or 1)`, category: "Ghosts" },
    { id: `${id}_dir_down`, label: `${label} Dir Down`, desc: `${label} moving Down (0 or 1)`, category: "Ghosts" },
    { id: `${id}_dir_left`, label: `${label} Dir Left`, desc: `${label} moving Left (0 or 1)`, category: "Ghosts" },
    { id: `${id}_dir_right`, label: `${label} Dir Right`, desc: `${label} moving Right (0 or 1)`, category: "Ghosts" },
    { id: `${id}_distance`, label: `${label} Distance`, desc: `Normalized Euclidean distance to ${label} [0, 1]`, category: "Ghosts" },
    { id: `${id}_vulnerable`, label: `${label} Vulnerable`, desc: `1 if ${label} is frightened/vulnerable, else 0`, category: "Ghosts" },
    { id: `${id}_active`, label: `${label} Active`, desc: `1 if ${label} is active in maze, else 0`, category: "Ghosts" },
  ]),

  // C. Nearby Environment (4 directions x 4 = 16 features)
  ...DIRS.flatMap(({ id, label }) => [
    { id: `adj_${id}_wall`, label: `Adj ${label} Wall`, desc: `1 if wall blocks ${label}, else 0`, category: "Nearby Environment" },
    { id: `adj_${id}_pellet`, label: `Adj ${label} Pellet`, desc: `1 if normal pellet is ${label}, else 0`, category: "Nearby Environment" },
    { id: `adj_${id}_power_pellet`, label: `Adj ${label} Power Pellet`, desc: `1 if power pellet is ${label}, else 0`, category: "Nearby Environment" },
    { id: `adj_${id}_ghost`, label: `Adj ${label} Ghost`, desc: `1 if ghost occupies ${label} cell, else 0`, category: "Nearby Environment" },
  ]),

  // D. Target Information (6 features)
  { id: "target_pellet_dx", label: "Target Pellet dX", desc: "Normalized X delta to nearest reachable pellet [-1, 1]", category: "Targets" },
  { id: "target_pellet_dy", label: "Target Pellet dY", desc: "Normalized Y delta to nearest reachable pellet [-1, 1]", category: "Targets" },
  { id: "target_pellet_distance", label: "Target Pellet Manhattan Dist", desc: "Normalized Manhattan distance to nearest reachable pellet [0, 1]", category: "Targets" },
  { id: "target_power_pellet_dx", label: "Target Power Pellet dX", desc: "Normalized X delta to nearest reachable power pellet [-1, 1]", category: "Targets" },
  { id: "target_power_pellet_dy", label: "Target Power Pellet dY", desc: "Normalized Y delta to nearest reachable power pellet [-1, 1]", category: "Targets" },
  { id: "target_power_pellet_distance", label: "Target Power Pellet Manhattan Dist", desc: "Normalized Manhattan distance to nearest reachable power pellet [0, 1]", category: "Targets" },

  // E. Additional Game Information (5 features)
  { id: "remaining_pellets", label: "Remaining Pellets", desc: "Normalized remaining normal pellets [0, 1]", category: "Game State" },
  { id: "power_mode_active", label: "Power Mode Active", desc: "1 if power mode is active, else 0", category: "Game State" },
  { id: "power_mode_remaining", label: "Power Mode Remaining", desc: "Normalized remaining power mode duration [0, 1]", category: "Game State" },
  { id: "lives_remaining", label: "Lives Remaining", desc: "Normalized remaining lives [0, 1]", category: "Game State" },
  { id: "current_level", label: "Current Level", desc: "Normalized current maze level [0, 1]", category: "Game State" },
];
