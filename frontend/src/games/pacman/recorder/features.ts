import { FeatureOption } from "../../../types/train";

export const PACMAN_FEATURES: FeatureOption[] = [
  // Grid coordinates
  { id: "pacman_tile_x", label: "Pac-Man Grid X", desc: "Grid column of Pac-Man (0 to 27)", category: "Pac-Man Grid" },
  { id: "pacman_tile_y", label: "Pac-Man Grid Y", desc: "Grid row of Pac-Man (0 to 30)", category: "Pac-Man Grid" },
  { id: "pacman_dir", label: "Pac-Man Direction", desc: "Current direction (1=Right, 2=Down, 3=Left, 4=Up)", category: "Pac-Man Grid" },

  // Legal actions (Wall collision sensors)
  { id: "can_move_up", label: "Can Move Up", desc: "1 if path is open upward, 0 if blocked by wall", category: "Legal Moves" },
  { id: "can_move_down", label: "Can Move Down", desc: "1 if path is open downward, 0 if blocked by wall", category: "Legal Moves" },
  { id: "can_move_left", label: "Can Move Left", desc: "1 if path is open leftward, 0 if blocked by wall", category: "Legal Moves" },
  { id: "can_move_right", label: "Can Move Right", desc: "1 if path is open rightward, 0 if blocked by wall", category: "Legal Moves" },

  // Immediate neighbor vision (0=empty, 1=wall, 2=egg, 3=energizer, 4-9=ghosts)
  { id: "tile_up_type", label: "Tile Above Type", desc: "Object type in tile directly above", category: "Local Vision" },
  { id: "tile_down_type", label: "Tile Below Type", desc: "Object type in tile directly below", category: "Local Vision" },
  { id: "tile_left_type", label: "Tile Left Type", desc: "Object type in tile directly to left", category: "Local Vision" },
  { id: "tile_right_type", label: "Tile Right Type", desc: "Object type in tile directly to right", category: "Local Vision" },

  // Ghost proximity
  { id: "closest_ghost_dist", label: "Closest Ghost Distance", desc: "Distance in tiles to the nearest ghost", category: "Ghost Proximity" },
  { id: "closest_ghost_state", label: "Closest Ghost State", desc: "0=chase/dangerous, 1=frightened/edible, 2=eaten", category: "Ghost Proximity" },
  { id: "closest_ghost_dx", label: "Closest Ghost Relative X", desc: "Relative tile X offset to nearest ghost", category: "Ghost Proximity" },
  { id: "closest_ghost_dy", label: "Closest Ghost Relative Y", desc: "Relative tile Y offset to nearest ghost", category: "Ghost Proximity" },
  { id: "blinky_dist", label: "Blinky Distance", desc: "Distance to Blinky (red)", category: "Ghost Proximity" },
  { id: "pinky_dist", label: "Pinky Distance", desc: "Distance to Pinky (pink)", category: "Ghost Proximity" },
  { id: "inky_dist", label: "Inky Distance", desc: "Distance to Inky (cyan)", category: "Ghost Proximity" },
  { id: "clyde_dist", label: "Clyde Distance", desc: "Distance to Clyde (orange)", category: "Ghost Proximity" },

  // Collectibles proximity
  { id: "nearest_egg_dist", label: "Nearest Egg Distance", desc: "Tile distance to closest normal pellet", category: "Collectibles" },
  { id: "nearest_egg_dx", label: "Nearest Egg Relative X", desc: "Relative tile X offset to closest pellet", category: "Collectibles" },
  { id: "nearest_egg_dy", label: "Nearest Egg Relative Y", desc: "Relative tile Y offset to closest pellet", category: "Collectibles" },
  { id: "nearest_energizer_dist", label: "Nearest Energizer Distance", desc: "Tile distance to closest power pellet", category: "Collectibles" },
  { id: "pellets_remaining", label: "Pellets Remaining", desc: "Total uneaten pellets on board", category: "Collectibles" },

  // Pixel legacy coordinates
  { id: "pacman_x", label: "Pac-Man Pixel X", desc: "Exact pixel X coordinate", category: "Continuous State" },
  { id: "pacman_y", label: "Pac-Man Pixel Y", desc: "Exact pixel Y coordinate", category: "Continuous State" },
];
