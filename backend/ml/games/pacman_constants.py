"""Constants and feature definitions for Pac-Man game."""

NUMERIC_FEATURES = [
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
]

CATEGORICAL_FEATURES = []

VALID_ACTIONS = ["none", "up", "down", "left", "right"]

TARGET_COLUMN = "action"
