import type { ModalGroupAction, ModalTabDefinition } from "@/types/modalOptions";
import {
  usePacmanVisualizerStore,
  type PacmanPathOverlayToggles,
} from "./pacmanPathVisualizer";

const PATH_ITEMS: Array<{
  key: keyof PacmanPathOverlayToggles;
  title: string;
  subtitle: string;
  badgeColor: string;
  badge: string;
}> = [
  {
    key: "nearestEgg",
    title: "Nearest Egg",
    subtitle: "BFS shortest allowed path from Pac-Man to nearest active egg",
    badgeColor: "#a3e635",
    badge: "E",
  },
  {
    key: "nearestPowerButton",
    title: "Nearest Power Button",
    subtitle: "BFS shortest allowed path from Pac-Man to nearest active power pellet",
    badgeColor: "#f472b6",
    badge: "P",
  },
  {
    key: "ghost1",
    title: "Ghost 1 (Nearest)",
    subtitle: "BFS shortest allowed path to closest active ghost (cyan dashed if scared)",
    badgeColor: "#ef4444",
    badge: "G1",
  },
  {
    key: "ghost2",
    title: "Ghost 2",
    subtitle: "BFS shortest allowed path to 2nd nearest active ghost",
    badgeColor: "#fb923c",
    badge: "G2",
  },
  {
    key: "ghost3",
    title: "Ghost 3",
    subtitle: "BFS shortest allowed path to 3rd nearest active ghost",
    badgeColor: "#22d3ee",
    badge: "G3",
  },
  {
    key: "ghost4",
    title: "Ghost 4",
    subtitle: "BFS shortest allowed path to 4th nearest active ghost",
    badgeColor: "#c084fc",
    badge: "G4",
  },
];

export function subscribePacmanVisualizer(listener: () => void): () => void {
  return usePacmanVisualizerStore.subscribe(listener);
}

export function getPacmanVisualizerTabs(): ModalTabDefinition[] {
  const { toggles, setToggle, setAll } = usePacmanVisualizerStore.getState();
  const enabledCount = Object.values(toggles).filter(Boolean).length;

  const actions: ModalGroupAction[] = [];
  if (enabledCount < PATH_ITEMS.length) {
    actions.push({ label: "Show all", onClick: () => setAll(true), variant: "primary" });
  }
  if (enabledCount > 0) {
    actions.push({ label: "Clear", onClick: () => setAll(false), variant: "secondary" });
  }

  return [
    {
      id: "in-game",
      name: "Game Visualizer",
      options: [
        {
          id: "pacman-shortest-paths",
          type: "group",
          content: {
            name: `In-Game Shortest Maze Paths (${enabledCount}/${PATH_ITEMS.length} active)`,
            actions,
            content: PATH_ITEMS.map((item) => ({
              id: `path-${item.key}`,
              type: "toggle" as const,
              content: {
                title: item.title,
                subtitle: item.subtitle,
                badge: item.badge,
                badgeColor: item.badgeColor,
                default: false,
                value: toggles[item.key],
                onChange: (checked: boolean) => setToggle(item.key, checked),
              },
            })),
          },
        },
      ],
    },
  ];
}
