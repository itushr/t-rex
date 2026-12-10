import type { GameConfigContentProps } from "@/types/rl";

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
  label: string;
  desc: string;
  color: string;
}> = [
  { key: "blinky", label: "Blinky", desc: "Red chaser ghost", color: "#ed1b24" },
  { key: "pinky", label: "Pinky", desc: "Pink ambusher ghost", color: "#feaec9" },
  { key: "inky", label: "Inky", desc: "Cyan flanker ghost", color: "#4dd0e1" },
  { key: "clyde", label: "Clyde", desc: "Orange scatter ghost", color: "#f99c00" },
];

export function normalizePacmanGameConfig(raw?: Partial<PacmanGameConfig> | null): PacmanGameConfig {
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

export function applyPacmanGameConfig(rawConfig?: Record<string, any> | null, customWin?: any): void {
  const normalized = normalizePacmanGameConfig(rawConfig as Partial<PacmanGameConfig> | undefined);
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  if (!win) return;

  if (typeof win.applyPacmanGameConfig === "function") {
    win.applyPacmanGameConfig(normalized);
  } else {
    win.PACMAN_GAME_CONFIG = normalized;
  }
}

export function PacmanGameConfigContent({
  gameConfig,
  onChange,
}: GameConfigContentProps<PacmanGameConfig>) {
  const cfg = normalizePacmanGameConfig(gameConfig);

  const toggleGhost = (key: keyof PacmanGameConfig["ghosts"]) => {
    onChange({
      ...cfg,
      ghosts: {
        ...cfg.ghosts,
        [key]: !cfg.ghosts[key],
      },
    });
  };

  const togglePowerButtons = () => {
    onChange({
      ...cfg,
      powerButtons: !cfg.powerButtons,
    });
  };

  return (
    <div className="p-5 max-h-64 overflow-y-auto space-y-3 text-xs">
      <div className="space-y-2">
        <div className="text-[11px] font-mono text-neutral-400 px-1">Ghosts</div>
        {GHOST_ITEMS.map((g) => (
          <label
            key={g.key}
            className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50"
          >
            <div className="flex items-center gap-3">
              <span
                className="size-2.5 rounded-full shrink-0"
                style={{ backgroundColor: g.color }}
              />
              <div className="flex flex-col gap-0.5">
                <span className="font-mono text-white">{g.label}</span>
                <span className="text-[10px] text-neutral-400">{g.desc}</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={cfg.ghosts[g.key]}
              onChange={() => toggleGhost(g.key)}
              className="rounded accent-white size-3.5 shrink-0"
            />
          </label>
        ))}
      </div>

      <div className="space-y-2 pt-1">
        <div className="text-[11px] font-mono text-neutral-400 px-1">Power-Ups</div>
        <label className="flex items-center justify-between p-2 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50">
          <div className="flex flex-col gap-0.5 pr-3">
            <span className="font-mono text-white">Power Buttons</span>
            <span className="text-[10px] text-neutral-400">
              Enable corner power pellets that frighten ghosts
            </span>
          </div>
          <input
            type="checkbox"
            checked={cfg.powerButtons}
            onChange={togglePowerButtons}
            className="rounded accent-white size-3.5 shrink-0"
          />
        </label>
      </div>
    </div>
  );
}

export default PacmanGameConfigContent;
