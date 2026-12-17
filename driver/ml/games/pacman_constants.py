"""Constants and feature definitions for Pac-Man game."""

NUMERIC_FEATURES = [
    # Legal Move / Wall Flags (4)
    "can_u",
    "can_d",
    "can_l",
    "can_r",
    # Closest Active Egg via BFS (5)
    "closest_egg_side_u",
    "closest_egg_side_d",
    "closest_egg_side_l",
    "closest_egg_side_r",
    "closest_egg_distance",
    # Ghost 1 (nearest by BFS shortest distance) (7)
    "ghost1_side_u",
    "ghost1_side_d",
    "ghost1_side_l",
    "ghost1_side_r",
    "ghost1_shortest_distance",
    "ghost1_direction",
    "ghost1_scared",
    # Ghost 2 (2nd nearest) (7)
    "ghost2_side_u",
    "ghost2_side_d",
    "ghost2_side_l",
    "ghost2_side_r",
    "ghost2_shortest_distance",
    "ghost2_direction",
    "ghost2_scared",
    # Ghost 3 (3rd nearest) (7)
    "ghost3_side_u",
    "ghost3_side_d",
    "ghost3_side_l",
    "ghost3_side_r",
    "ghost3_shortest_distance",
    "ghost3_direction",
    "ghost3_scared",
    # Ghost 4 (4th nearest) (7)
    "ghost4_side_u",
    "ghost4_side_d",
    "ghost4_side_l",
    "ghost4_side_r",
    "ghost4_shortest_distance",
    "ghost4_direction",
    "ghost4_scared",
]

CATEGORICAL_FEATURES = []

VALID_ACTIONS = ["none", "up", "down", "left", "right"]

TARGET_COLUMN = "action"
