const SUPPORTED_GAMES = new Set(["t-rex", "flappy-bird", "pacman"]);

const GAME_ALIASES: Record<string, string> = {
  dino: "t-rex",
  trex: "t-rex",
  "t-rex": "t-rex",
  flappybird: "flappy-bird",
  flappy: "flappy-bird",
  "flappy-bird": "flappy-bird",
  pacman: "pacman",
  "pac-man": "pacman",
};

export class InvalidGameError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidGameError";
  }
}

export function normalizeGameName(game?: string | null): string {
  const raw = (game ?? "").trim().toLowerCase().replace(/_/g, "-");
  const normalized = GAME_ALIASES[raw] ?? raw;
  if (!SUPPORTED_GAMES.has(normalized)) {
    const supported = Array.from(SUPPORTED_GAMES).sort().join(", ");
    throw new InvalidGameError(`Unsupported game '${game ?? ""}'. Supported games: ${supported}`);
  }
  return normalized;
}

export function inferGameName(samples: Record<string, unknown>[], explicitGame?: string | null): string {
  if (explicitGame && explicitGame.trim().length > 0) {
    return normalizeGameName(explicitGame);
  }
  const first = samples[0] ?? {};
  if ("bird_y" in first) return "flappy-bird";
  if (
    "pacman_tile_x" in first ||
    "pacman_x" in first ||
    "closest_egg_distance" in first ||
    "ghost1_shortest_distance" in first
  ) {
    return "pacman";
  }
  return "t-rex";
}

export function makeR2Key(userId: string, gameId: string, category: string, filename: string): string {
  return `${userId}/${gameId}/${category}/${filename}`;
}
