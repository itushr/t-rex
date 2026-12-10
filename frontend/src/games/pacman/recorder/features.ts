import { FeatureOption } from "../../../types/train";

const DIRS = [
  { id: "u", label: "Up" },
  { id: "d", label: "Down" },
  { id: "l", label: "Left" },
  { id: "r", label: "Right" },
] as const;

const GHOST_SLOTS = [1, 2, 3, 4] as const;

export const PACMAN_FEATURES: FeatureOption[] = [
  // A. Legal Move / Wall Flags wrt Pac-Man (4 features)
  ...DIRS.map(({ id, label }) => ({
    id: `can_${id}`,
    label: `Can Move ${label}`,
    desc: `1 if ${label} tile is walkable / legal from Pac-Man, else 0`,
    category: "Movement",
  })),

  // B. Closest Egg via BFS Shortest Path (5 features)
  ...DIRS.map(({ id, label }) => ({
    id: `closest_egg_side_${id}`,
    label: `Closest Egg Side ${label}`,
    desc: `1 if BFS shortest path to closest active egg starts ${label}, else 0`,
    category: "Closest Egg",
  })),
  {
    id: "closest_egg_distance",
    label: "Closest Egg Distance",
    desc: "Normalized BFS shortest maze distance to closest active egg [0, 1]",
    category: "Closest Egg",
  },

  // C. Sorted Ghosts by Ascending BFS Shortest Distance (4 x 7 = 28 features)
  ...GHOST_SLOTS.flatMap((slot) => [
    ...DIRS.map(({ id, label }) => ({
      id: `ghost${slot}_side_${id}`,
      label: `Ghost ${slot} Side ${label}`,
      desc: `1 if BFS shortest path to ${slot === 1 ? "nearest" : `ranked #${slot}`} ghost starts ${label}, else 0`,
      category: `Ghost ${slot}`,
    })),
    {
      id: `ghost${slot}_shortest_distance`,
      label: `Ghost ${slot} Shortest Distance`,
      desc: `Normalized BFS shortest maze distance to ranked #${slot} ghost [0, 1]`,
      category: `Ghost ${slot}`,
    },
    {
      id: `ghost${slot}_direction`,
      label: `Ghost ${slot} Direction`,
      desc: `1 if ranked #${slot} ghost is approaching Pac-Man, 0 if moving away`,
      category: `Ghost ${slot}`,
    },
    {
      id: `ghost${slot}_scared`,
      label: `Ghost ${slot} Scared`,
      desc: `1 if ranked #${slot} ghost is frightened/edible, else 0`,
      category: `Ghost ${slot}`,
    },
  ]),
];
