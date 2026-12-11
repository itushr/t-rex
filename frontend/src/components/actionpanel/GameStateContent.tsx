import { useEffect, useMemo, useRef, useState } from "react";
import { getGameDefinition, type GameDefinition } from "@/constants/games";

export interface GameStateInputRow {
  id: string;
  label: string;
  desc?: string;
  category: string;
  value: unknown;
  formattedValue: string;
}

export interface GameStateContentProps {
  gameId: string;
  isOpen?: boolean;
  getSnapshot?: () => Record<string, any> | null;
}

export function formatRecorderValue(val: unknown): string {
  if (val === null || val === undefined) return "—";
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "—";
    return Number.isInteger(val) ? String(val) : String(Number(val.toFixed(4)));
  }
  if (typeof val === "boolean") {
    return val ? "1" : "0";
  }
  return String(val);
}

export function buildRecorderInputRows(
  gameDef: GameDefinition | undefined,
  snapshot: Record<string, any> | null
): GameStateInputRow[] {
  const features = gameDef?.features ?? [];
  const seen = new Set<string>();
  const rows: GameStateInputRow[] = [];

  for (const f of features) {
    seen.add(f.id);
    const val = snapshot ? snapshot[f.id] : undefined;
    rows.push({
      id: f.id,
      label: f.label,
      desc: f.desc,
      category: f.category || "Recorder",
      value: val,
      formattedValue: formatRecorderValue(val),
    });
  }

  if (snapshot) {
    for (const key of Object.keys(snapshot)) {
      if (key === "action" || seen.has(key)) continue;
      const val = snapshot[key];
      rows.push({
        id: key,
        label: key,
        category: "Extra",
        value: val,
        formattedValue: formatRecorderValue(val),
      });
    }
  }

  return rows;
}

function readSnapshotForGame(
  gameDef: GameDefinition | undefined,
  customGetter?: () => Record<string, any> | null
): Record<string, any> | null {
  try {
    if (customGetter) {
      const res = customGetter();
      if (res && typeof res === "object") return res;
    }
    const adapter = gameDef?.adapter;
    if (!adapter?.snapshot) return null;
    const inst = adapter.getRunnerInstance?.();
    const snap = adapter.snapshot(inst, "none");
    return snap && typeof snap === "object" ? (snap as Record<string, any>) : null;
  } catch {
    return null;
  }
}

export function GameStateContent({
  gameId,
  isOpen = true,
  getSnapshot,
}: GameStateContentProps) {
  const gameDef = useMemo(() => getGameDefinition(gameId), [gameId]);
  const getSnapshotRef = useRef(getSnapshot);
  getSnapshotRef.current = getSnapshot;

  const [snapshot, setSnapshot] = useState<Record<string, any> | null>(() =>
    readSnapshotForGame(gameDef, getSnapshot)
  );
  const lastGameIdRef = useRef<string>(gameId);

  useEffect(() => {
    if (lastGameIdRef.current !== gameId) {
      lastGameIdRef.current = gameId;
      setSnapshot(readSnapshotForGame(gameDef, getSnapshotRef.current));
    }
  }, [gameId, gameDef]);

  useEffect(() => {
    if (!isOpen || !gameDef) return;

    const poll = () => {
      const next = readSnapshotForGame(gameDef, getSnapshotRef.current);
      if (next !== null) {
        setSnapshot(next);
      }
    };

    poll();
    const timer = window.setInterval(poll, 100);
    return () => window.clearInterval(timer);
  }, [isOpen, gameDef]);

  const rows = useMemo(
    () => buildRecorderInputRows(gameDef, snapshot),
    [gameDef, snapshot]
  );

  if (!gameDef || rows.length === 0) {
    return (
      <div className="p-8 text-center text-neutral-400 text-xs font-mono">
        No recorder inputs configured for this game.
      </div>
    );
  }

  return (
    <div className="p-4 max-h-80 overflow-y-auto space-y-2.5 text-xs font-mono">
      <div className="flex items-center justify-between px-1 text-[11px] text-neutral-400">
        <span>
          {gameDef.name} · {rows.length} recorder inputs
        </span>
        <span className={snapshot ? "text-emerald-400" : "text-neutral-500"}>
          {snapshot ? "Live" : "Waiting"}
        </span>
      </div>

      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-neutral-800 text-neutral-400 text-[11px]">
            <th className="py-2 pr-3 font-medium">Input</th>
            <th className="py-2 px-2 font-medium">Group</th>
            <th className="py-2 pl-3 text-right font-medium">Value</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isBinaryOne = r.value === 1 || r.value === true;
            const isBinaryZero = r.value === 0 || r.value === false;
            const valClass =
              r.value === undefined || r.value === null
                ? "text-neutral-500"
                : isBinaryOne
                  ? "text-emerald-400 font-semibold"
                  : isBinaryZero
                    ? "text-neutral-400"
                    : "text-white font-semibold";

            return (
              <tr
                key={r.id}
                title={r.desc || r.label}
                className="border-b border-neutral-800/50 hover:bg-neutral-800/30"
              >
                <td className="py-1.5 pr-3">
                  <div className="text-neutral-100">{r.id}</div>
                  {r.label && r.label !== r.id && (
                    <div className="text-[10px] text-neutral-500 font-sans">{r.label}</div>
                  )}
                </td>
                <td className="py-1.5 px-2">
                  <span className="px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-800 text-[10px] text-neutral-300">
                    {r.category}
                  </span>
                </td>
                <td className={`py-1.5 pl-3 text-right tabular-nums ${valClass}`}>
                  {r.formattedValue}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default GameStateContent;
