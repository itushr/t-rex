export type DinoMotion = "ground" | "ducking" | "jump_up" | "jump_down";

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
  dino_motion: DinoMotion;
  tti_bucket: string;
  obst_type: string;
  dinoX: number;
  speed: number;
  jumping: boolean;
  ducking: boolean;
  crashed: boolean;
  threat: DinoThreatInfo | null;
}

function inferObstacleWidth(type: string, size: number): number {
  if (type === "CACTUS_SMALL") return 17 * size;
  if (type === "CACTUS_LARGE") return 25 * size;
  if (type === "PTERODACTYL") return 46;
  return 20 * size;
}

export function extractDinoRLState(runner: any): DinoRLState {
  const dinoX = Number(runner?.tRex?.xPos) || 50;
  const speed = Number(runner?.currentSpeed) || 0;
  const crashed = Boolean(runner?.crashed);

  if (!runner?.tRex) {
    return {
      dino_motion: "ground",
      tti_bucket: "none",
      obst_type: "none",
      dinoX,
      speed,
      jumping: false,
      ducking: false,
      crashed,
      threat: null,
    };
  }

  const rex = runner.tRex;
  const jumping = Boolean(rex.jumping);
  const ducking = Boolean(rex.ducking);

  let dino_motion: DinoMotion = "ground";
  if (jumping) {
    dino_motion = (rex.jumpVelocity ?? 0) < 0 ? "jump_up" : "jump_down";
  } else if (ducking) {
    dino_motion = "ducking";
  }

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

  const nextObs = approaching[0] ?? null;
  let threat: DinoThreatInfo | null = null;
  let tti_bucket = "none";
  let obst_type = "none";

  if (nextObs) {
    const distFromDino = nextObs.x - dinoX;
    const tti = speed > 0 ? distFromDino / speed : -1;
    threat = {
      ...nextObs,
      distFromDino,
      tti,
    };

    if (distFromDino <= 500 && tti > 0) {
      if (tti > 24) tti_bucket = "far";
      else if (tti > 16) tti_bucket = "mid";
      else if (tti > 9) tti_bucket = "close";
      else tti_bucket = "imminent";
    } else if (distFromDino <= 0) {
      tti_bucket = "imminent";
    }

    if (distFromDino <= 500 && tti <= 35) {
      if (nextObs.type.includes("PTERODACTYL") || nextObs.type.includes("BIRD")) {
        obst_type = nextObs.y <= 55 ? "bird_high" : nextObs.y <= 85 ? "bird_mid" : "bird_low";
      } else {
        obst_type = "cactus";
      }
    }
  }

  return {
    dino_motion,
    tti_bucket,
    obst_type,
    dinoX,
    speed,
    jumping,
    ducking,
    crashed,
    threat,
  };
}

export function serializeDinoState(s: DinoRLState): string {
  return `${s.dino_motion}|${s.tti_bucket}|${s.obst_type}`;
}
