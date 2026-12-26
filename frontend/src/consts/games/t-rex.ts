export const TREX_GAME = {
  id: "t-rex",
  name: "Chrome Dino T-Rex",
  thumbnail: "/dino.svg",
  aliases: ["trex", "dino"],
  wasm: { path: "t-rex/t-rex.js", factory: "createTrexGame" },
  settings: { rendering: true, sound: true, speed: 1.0, cactus: true, bird: true, nightMode: true },
  settingsMeta: {
    speed: { label: "Game Speed", subtitle: "Simulation speed multiplier", range: [0.1, 10], step: 0.1 },
    cactus: { label: "Cactus" },
    bird: { label: "Bird" },
    nightMode: { label: "Night Mode" },
  },
  canvas: { background: "#f7f7f7", pixelated: true, invertClass: "inverted" },
  actions: ["stand", "jump", "duck"],
  rl: { tickMs: 10, restartDelayMs: 300 },
  features: {
    speed: "speed",
    jumping: "jumping",
    ducking: "ducking",
    obstacle1_x: "obstacle1_x",
    obstacle1_y: "obstacle1_y",
    obstacle1_width: "obstacle1_width",
    obstacle1_size: "obstacle1_size",
    obstacle1_type: "obstacle1_type",
    obstacle1_gap: "obstacle1_gap",
    obstacle1_dist: "obstacle1_x < 0 ? -1 : max(0, obstacle1_x - dino_x)",
    obstacle2_x: "obstacle2_x",
    obstacle2_y: "obstacle2_y",
    obstacle2_width: "obstacle2_width",
    obstacle2_size: "obstacle2_size",
    obstacle2_type: "obstacle2_type",
    time_to_impact: "obstacle1_x < 0 || speed <= 0 ? -1 : obstacle1_dist / speed",
    next_gap: "(obstacle2_x - (obstacle1_x + obstacle1_width)) / speed"
  },
  state: {
    tti_bucket: {
      discrete: [
        { when: "obstacle1_x < 0", value: "none" },
        { when: "time_to_impact < 0.15", value: "0.15-" },
        // { when: "time_to_impact < 0.20", value: "0.20-" },
        { when: "time_to_impact < 0.25", value: "0.25-" },
        // { when: "time_to_impact < 0.30", value: "0.30-" },
        { when: "time_to_impact < 0.35", value: "0.35-" },
        { when: "time_to_impact < 0.45", value: "0.45-" },
      ],
      default: "45/+",
    },
    jumping: "jumping",
    // ducking: "ducking",
    obstacle_zone: {
      discrete: [
        { when: "obstacle1_x < 0", value: "none" },
        { when: "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.1", value: "air_high" },
        // { when: "obstacle1_type == 'PTERODACTYL' && obstacle1_y <= 1.7", value: "air_mid" },
        // { when: "obstacle1_type == 'CACTUS_LARGE'", value: "ground_tall" },
      ],
      default: "ground_low",
    },
    // obstacle_width: {
    //   discrete: [
    //     { when: "obstacle1_x < 0", value: "none" },
    //     { when: "obstacle1_size >= 2", value: "wide" },
    //   ],
    //   default: "narrow",
    // },
    // next_gap: {
    //   discrete: [
    //     {
    //       when: "obstacle1_x >= 0 && obstacle2_x >= 0 && speed > 0 && ((obstacle2_x - (obstacle1_x + obstacle1_width)) / speed) <= 0.583",
    //       value: "tight",
    //     },
    //   ],
    //   default: "clear",
    // },
  },
  rewards: [
    { event: "game_over", points: -10.0 },
    { event: "obstacle_cleared", points: 1.0 },
    { event: "jump", points: -0.02 },
    { event: "duck", points: -0.02 },
    { when: "!crashed", points: 0.0, enabled: false },
  ],
  controls: {
    keyboard: [
      { codes: ["Space", "ArrowUp", "KeyW"], control: "jump", mode: "trigger", release: "releaseJump", onGameOver: "restart", onPaused: "resume" },
      { codes: ["ArrowDown", "KeyS"], control: "duck", mode: "hold" },
      { codes: ["Enter"], lifecycle: "start", when: ["waiting", "game_over"] },
      { codes: ["KeyP"], lifecycle: "togglePause" },
      { codes: ["KeyR"], lifecycle: "restart" },
    ],
    mouse: [
      { buttons: [0], control: "jump", mode: "trigger", release: "releaseJump", onGameOver: "restart", onPaused: "resume" },
      { buttons: [2], control: "duck", mode: "hold" },
    ],
    touch: [
      { gesture: "tap", zone: "any", control: "jump", mode: "trigger", release: "releaseJump", onGameOver: "restart", onPaused: "resume" },
      { gesture: "swipe-down", zone: "any", control: "duck", mode: "hold" },
    ],
  },
} as const;
