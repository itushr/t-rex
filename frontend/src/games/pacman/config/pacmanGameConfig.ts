import type { ModalTabDefinition } from "@/types/modalOptions";
import type { GameConfigTabContext } from "@/types/rl";

export interface PacmanGameConfig {
  ghosts: {
    blinky: boolean;
    pinky: boolean;
    inky: boolean;
    clyde: boolean;
  };
  powerButtons: boolean;
}

export const DEFAULT_PACMAN_GAME_CONFIG: PacmanGameConfig = {
  ghosts: {
    blinky: true,
    pinky: true,
    inky: true,
    clyde: true,
  },
  powerButtons: true,
};

const GHOST_ITEMS: Array<{
  key: keyof PacmanGameConfig["ghosts"];
  title: string;
  subtitle: string;
  dotColor: string;
}> = [
  { key: "blinky", title: "Blinky", subtitle: "Red chaser ghost", dotColor: "#ed1b24" },
  { key: "pinky", title: "Pinky", subtitle: "Pink ambusher ghost", dotColor: "#feaec9" },
  { key: "inky", title: "Inky", subtitle: "Cyan flanker ghost", dotColor: "#4dd0e1" },
  { key: "clyde", title: "Clyde", subtitle: "Orange scatter ghost", dotColor: "#f99c00" },
];

export function normalizePacmanGameConfig(
  raw?: Partial<PacmanGameConfig> | null
): PacmanGameConfig {
  return {
    ghosts: {
      blinky: raw?.ghosts?.blinky !== false,
      pinky: raw?.ghosts?.pinky !== false,
      inky: raw?.ghosts?.inky !== false,
      clyde: raw?.ghosts?.clyde !== false,
    },
    powerButtons: raw?.powerButtons !== false,
  };
}

export function applyPacmanGameConfig(
  rawConfig?: Record<string, any> | null,
  customWin?: any
): void {
  const normalized = normalizePacmanGameConfig(
    rawConfig as Partial<PacmanGameConfig> | undefined
  );
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  if (!win) return;

  if (typeof win.applyPacmanGameConfig === "function") {
    win.applyPacmanGameConfig(normalized);
  } else {
    win.PACMAN_GAME_CONFIG = normalized;
  }
}

export function getPacmanConfigTabs({
  gameConfig,
  onChange,
}: GameConfigTabContext<PacmanGameConfig>): ModalTabDefinition[] {
  const cfg = normalizePacmanGameConfig(gameConfig);

  return [
    {
      id: "game_config",
      name: "Game Config",
      options: [
        {
          id: "pacman-ghosts",
          type: "group",
          content: {
            name: "Ghosts",
            content: GHOST_ITEMS.map((g) => ({
              id: `ghost-${g.key}`,
              type: "toggle" as const,
              content: {
                title: g.title,
                subtitle: g.subtitle,
                dotColor: g.dotColor,
                default: true,
                value: cfg.ghosts[g.key],
                onChange: (checked: boolean) =>
                  onChange({
                    ...cfg,
                    ghosts: {
                      ...cfg.ghosts,
                      [g.key]: checked,
                    },
                  }),
              },
            })),
          },
        },
        {
          id: "pacman-power-ups",
          type: "group",
          content: {
            name: "Power-Ups",
            content: [
              {
                id: "power-buttons",
                type: "toggle",
                content: {
                  title: "Power Buttons",
                  subtitle: "Enable corner power pellets that frighten ghosts",
                  default: true,
                  value: cfg.powerButtons,
                  onChange: (checked) =>
                    onChange({
                      ...cfg,
                      powerButtons: checked,
                    }),
                },
              },
            ],
          },
        },
      ],
    },
  ];
}
