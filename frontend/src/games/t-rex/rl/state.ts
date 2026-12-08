export type DinoTTIBucket = "none" | "0-8" | "9-14" | "15-20" | "21-28" | "29+";
export type DinoObstacleZone = "none" | "ground_low" | "ground_tall" | "air_mid" | "air_high";
export type DinoObstacleWidth = "none" | "narrow" | "wide";
export type DinoNextGap = "tight" | "clear";

export interface DinoThreatInfo {
  x: number;
  y: number;
  width: number;
  size: number;
  type: string;
  distFromDino: number;
  tti: number;
}

export interface DinoRLState {
  tti_bucket: DinoTTIBucket;
  obstacle_zone: DinoObstacleZone;
  obstacle_width: DinoObstacleWidth;
  next_gap: DinoNextGap;
  dinoX: number;
  speed: number;
  jumping: boolean;
  ducking: boolean;
  crashed: boolean;
  threat: DinoThreatInfo | null;
}

const TIGHT_GAP_FRAMES = 35;

function inferObstacleWidth(type: string, size: number): number {
  if (type === "CACTUS_SMALL") return 17 * size;
  if (type === "CACTUS_LARGE") return 25 * size;
  if (type === "PTERODACTYL") return 46;
  return 20 * size;
}

function classifyTTI(tti: number): DinoTTIBucket {
  if (tti < 9) return "0-8";
  if (tti < 15) return "9-14";
  if (tti < 21) return "15-20";
  if (tti < 29) return "21-28";
  return "29+";
}

function classifyZone(type: string, y: number): DinoObstacleZone {
  if (type.includes("PTERODACTYL") || type.includes("BIRD")) {
    if (y <= 55) return "air_high";
    if (y <= 85) return "air_mid";
    return "ground_low";
  }
  return type === "CACTUS_LARGE" ? "ground_tall" : "ground_low";
}

export function extractDinoRLState(runner: any): DinoRLState {
  const dinoX = Number(runner?.tRex?.xPos) || 50;
  const speed = Number(runner?.currentSpeed) || 0;
  const crashed = Boolean(runner?.crashed);

  if (!runner?.tRex) {
    return {
      tti_bucket: "none",
      obstacle_zone: "none",
      obstacle_width: "none",
      next_gap: "clear",
      dinoX,
      speed,
      jumping: false,
      ducking: false,
      crashed,
      threat: null,
    };
  }

  const jumping = Boolean(runner.tRex.jumping);
  const ducking = Boolean(runner.tRex.ducking);

  const rawObs: any[] = Array.isArray(runner?.horizon?.obstacles) ? runner.horizon.obstacles : [];
  const approaching = rawObs
    .map((o) => {
      const x = Number(o.xPos);
      const y = Number(o.yPos);
      const size = Number(o.size) || 1;
      const type = String(o.typeConfig?.type ?? "none");
      const width = Number(o.width) || inferObstacleWidth(type, size);
      return { x, y, width, size, type };
    })
    .filter((o) => Number.isFinite(o.x) && o.x + o.width > dinoX)
    .sort((a, b) => a.x - b.x);

  const obs1 = approaching[0] ?? null;
  const obs2 = approaching[1] ?? null;

  let tti_bucket: DinoTTIBucket = "none";
  let obstacle_zone: DinoObstacleZone = "none";
  let obstacle_width: DinoObstacleWidth = "none";
  let next_gap: DinoNextGap = "clear";
  let threat: DinoThreatInfo | null = null;

  if (obs1) {
    const distFromDino = Math.max(0, obs1.x - dinoX);
    const tti = speed > 0 ? distFromDino / speed : 999;
    threat = { ...obs1, distFromDino, tti };

    tti_bucket = classifyTTI(tti);
    obstacle_zone = classifyZone(obs1.type, obs1.y);
    obstacle_width = obs1.size >= 2 ? "wide" : "narrow";

    if (obs2 && speed > 0) {
      const gapFrames = (obs2.x - (obs1.x + obs1.width)) / speed;
      if (gapFrames <= TIGHT_GAP_FRAMES) {
        next_gap = "tight";
      }
    }
  }

  return {
    tti_bucket,
    obstacle_zone,
    obstacle_width,
    next_gap,
    dinoX,
    speed,
    jumping,
    ducking,
    crashed,
    threat,
  };
}

export function serializeDinoState(s: DinoRLState): string {
  return `${s.tti_bucket}|${s.obstacle_zone}|${s.obstacle_width}|${s.next_gap}`;
}
