import {
  usePacmanVisualizerStore,
  type PacmanPathOverlayToggles,
} from "./pacmanPathVisualizer";

const PATH_ITEMS: Array<{
  key: keyof PacmanPathOverlayToggles;
  label: string;
  desc: string;
  color: string;
  badge: string;
}> = [
  {
    key: "nearestEgg",
    label: "Nearest Egg",
    desc: "BFS shortest allowed path from Pac-Man to nearest active egg",
    color: "#a3e635",
    badge: "E",
  },
  {
    key: "nearestPowerButton",
    label: "Nearest Power Button",
    desc: "BFS shortest allowed path from Pac-Man to nearest active power pellet",
    color: "#f472b6",
    badge: "P",
  },
  {
    key: "ghost1",
    label: "Ghost 1 (Nearest)",
    desc: "BFS shortest allowed path to closest active ghost (cyan dashed if scared)",
    color: "#ef4444",
    badge: "G1",
  },
  {
    key: "ghost2",
    label: "Ghost 2",
    desc: "BFS shortest allowed path to 2nd nearest active ghost",
    color: "#fb923c",
    badge: "G2",
  },
  {
    key: "ghost3",
    label: "Ghost 3",
    desc: "BFS shortest allowed path to 3rd nearest active ghost",
    color: "#22d3ee",
    badge: "G3",
  },
  {
    key: "ghost4",
    label: "Ghost 4",
    desc: "BFS shortest allowed path to 4th nearest active ghost",
    color: "#c084fc",
    badge: "G4",
  },
];

export function PacmanGameVisualizerContent() {
  const toggles = usePacmanVisualizerStore((s) => s.toggles);
  const togglePath = usePacmanVisualizerStore((s) => s.togglePath);
  const setAll = usePacmanVisualizerStore((s) => s.setAll);

  const enabledCount = Object.values(toggles).filter(Boolean).length;

  return (
    <div className="p-5 max-h-80 overflow-y-auto space-y-2.5 text-xs">
      <div className="flex items-center justify-between px-1 pb-1 text-[11px] font-mono text-neutral-400">
        <span>In-Game Shortest Maze Paths ({enabledCount}/6 active)</span>
        <div className="flex items-center gap-3">
          {enabledCount < PATH_ITEMS.length && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="text-white hover:underline cursor-pointer"
            >
              Show all
            </button>
          )}
          {enabledCount > 0 && (
            <button
              type="button"
              onClick={() => setAll(false)}
              className="text-neutral-300 hover:text-white hover:underline cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {PATH_ITEMS.map((item) => {
        const checked = toggles[item.key];
        return (
          <label
            key={item.key}
            className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-neutral-900/60 border border-neutral-800 cursor-pointer hover:bg-neutral-800/50"
          >
            <div className="flex items-center gap-3 min-w-0">
              <span
                className="inline-flex items-center justify-center px-1.5 py-0.5 rounded text-[10px] font-mono font-bold text-black shrink-0"
                style={{ backgroundColor: item.color }}
              >
                {item.badge}
              </span>
              <div className="flex flex-col gap-0.5 min-w-0">
                <span className="font-mono font-semibold text-white truncate">
                  {item.label}
                </span>
                <span className="text-[10px] text-neutral-400">{item.desc}</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={checked}
              onChange={() => togglePath(item.key)}
              className="rounded accent-white size-3.5 shrink-0"
            />
          </label>
        );
      })}
    </div>
  );
}

export default PacmanGameVisualizerContent;
