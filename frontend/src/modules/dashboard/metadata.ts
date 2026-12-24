import type { DashboardListItem } from "../../components/modules/fileApi";

export interface GameCardMeta {
  readonly name: string;
  readonly thumbnail?: string;
}

const TREX_META: GameCardMeta = { name: "T-Rex", thumbnail: "/dino.svg" };
const FLAPPY_META: GameCardMeta = { name: "Flappy Bird", thumbnail: "/games/flappy-bird/flappybird.png" };
const PACMAN_META: GameCardMeta = { name: "Pac-Man", thumbnail: "/games/pacman/preview.png" };

const GAME_META_LOOKUP: Readonly<Record<string, GameCardMeta>> = {
  "t-rex": TREX_META,
  trex: TREX_META,
  dino: TREX_META,
  "chrome t-rex runner": TREX_META,
  "flappy-bird": FLAPPY_META,
  flappybird: FLAPPY_META,
  "flappy-brird": FLAPPY_META,
  pacman: PACMAN_META,
  "pac-man": PACMAN_META,
};

export function getGameCardMeta(gameId?: string): GameCardMeta {
  const key = (gameId ?? "").trim().toLowerCase();
  if (!key) return { name: "Game" };
  return GAME_META_LOOKUP[key] ?? { name: gameId || "Game" };
}

export function getCardSubtitle(item: DashboardListItem): string {
  if (item.type === "dataset") return "Dataset";
  const cfg = item.config;
  const raw =
    (typeof cfg?.modelType === "string" && cfg.modelType) ||
    (typeof cfg?.model === "string" && cfg.model) ||
    (typeof cfg?.model_type === "string" && cfg.model_type) ||
    "Model";
  return raw.replace(/[_-]+/g, " ");
}

export function formatTimeAgo(ts?: string | number): string {
  if (ts == null) return "";
  const ms = typeof ts === "number" ? (ts < 1e12 ? ts * 1000 : ts) : Date.parse(ts);
  if (!Number.isFinite(ms)) return "";
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}
