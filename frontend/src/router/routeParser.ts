import { RouteInfo } from "./types";
import { DEFAULT_GAME_ID, normalizeGameId } from "../constants/games";

export function parseRoute(path = window.location.pathname): RouteInfo {
  if (path === "" || path === "/") return { type: "landing" };
  if (path === "/setup") return { type: "setup" };
  if (path === "/t-rex" || path === "/t-rex/") return { type: "t-rex" };
  if (path === "/dashboard/local") return { type: "dashboard", isLocal: true };
  if (path === "/dashboard") return { type: "dashboard", isLocal: false };

  const vizMatch = path.match(/^\/(?:try-web\/)?visualize(?:r)?\/(model|playback)\/(?:(private|local)\/)?([^/]+)(?:\/tree\/\d+)?\/?$/);
  if (vizMatch) {
    const isLoc = vizMatch[2] === "local";
    return {
      type: "visualizer",
      vizMode: vizMatch[1] as "model" | "playback",
      isLocal: isLoc,
      name: decodeURIComponent(vizMatch[3]),
    };
  }

  const autoMatchWithScope = path.match(/^\/(?:try-web\/)?autoplay\/(?:([a-zA-Z0-9_-]+)\/)?(private|local)\/([^/]+)\/?$/);
  if (autoMatchWithScope) {
    const gid = autoMatchWithScope[1];
    return {
      type: "autoplay",
      gameId: gid ? normalizeGameId(gid) : DEFAULT_GAME_ID,
      isLocal: autoMatchWithScope[2] === "local",
      modelName: decodeURIComponent(autoMatchWithScope[3]),
    };
  }

  const autoMatch = path.match(/^\/(?:try-web\/)?autoplay\/(?:([a-zA-Z0-9_-]+)\/)?([^/]+)\/?$/);
  if (autoMatch) {
    const gid = autoMatch[1];
    return {
      type: "autoplay",
      gameId: gid ? normalizeGameId(gid) : DEFAULT_GAME_ID,
      isLocal: false,
      modelName: decodeURIComponent(autoMatch[2]),
    };
  }

  const trainMatch = path.match(/^\/(?:try-web\/)?t(?:rain|ain)(?:\/([a-zA-Z0-9_-]+))?\/?$/);
  if (trainMatch) {
    return {
      type: "train",
      gameId: trainMatch[1] ? normalizeGameId(trainMatch[1]) : DEFAULT_GAME_ID,
    };
  }

  const playMatch = path.match(/^\/play\/([a-zA-Z0-9_-]+)\/?$/);
  if (playMatch) {
    return {
      type: "play",
      gameId: normalizeGameId(playMatch[1]),
    };
  }

  const rlMatch = path.match(/^\/try-web\/reinforce(?:ment)?(?:\/([a-zA-Z0-9_-]+))?\/?$/);
  if (rlMatch) {
    return {
      type: "reinforcement",
      gameId: rlMatch[1] ? normalizeGameId(rlMatch[1]) : DEFAULT_GAME_ID,
    };
  }

  const imMatch = path.match(/^\/try-web\/im+itation(?:\/([a-zA-Z0-9_-]+))?\/?$/);
  if (imMatch) {
    return {
      type: "immitation",
      gameId: imMatch[1] ? normalizeGameId(imMatch[1]) : DEFAULT_GAME_ID,
    };
  }

  if (path === "/try-web") return { type: "try-web" };

  const tryGame = path.match(/^\/try-web\/([a-zA-Z0-9_-]+)\/?$/);
  if (tryGame) return { type: "immitation", gameId: normalizeGameId(tryGame[1]) };

  return { type: "not-found" };
}
