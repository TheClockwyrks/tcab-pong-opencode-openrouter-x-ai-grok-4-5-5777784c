export const W = 1280;
export const H = 720;

export const COLORS = {
  bg: "#0b0e14",
  paddle1: "#3ae7c4",
  paddle2: "#ff5c8a",
  ball: "#f2f5f7",
  obstacles: "#ffb454",
  net: "#243044",
  text: "#e6edf3",
  textDim: "#8a94a6",
  panel: "rgba(14, 18, 28, 0.92)",
  panelBorder: "#1c2436",
} as const;

export const PADDLE_W = 16;
export const PADDLE_H = 110;
export const PADDLE_HALF = PADDLE_H / 2;
export const PADDLE1_X = 48;
export const PADDLE2_X = 1216;
export const PADDLE_SPEED = 720;
export const PADDLE_Y_MIN = 55;
export const PADDLE_Y_MAX = 665;

export const BALL_R = 11;
export const SERVE_SPEED = 520;
export const SPEED_MULT = 1.04;
export const SPEED_CAP = 980;
export const SPIN_FACTOR = 0.85;
export const SPIN_MAX = 900;
export const SPIN_HALF_LIFE = 0.8;

export const OBS_W = 20;
export const OBS_H = 140;
export const OBS_A = { x: 480, y: 150, w: OBS_W, h: OBS_H };
export const OBS_B = { x: 780, y: 430, w: OBS_W, h: OBS_H };

export const AI_SPEED = 560;
export const AI_REACTION = 0.12;
export const AI_DEADZONE = 10;

export const PHYSICS_DT = 1 / 120;
export const COUNTDOWN_S = 1.0;
export const WIN_SCORE = 11;
export const WIN_MARGIN = 2;

export const TRAIL_DURATION = 0.13;
export const FONT =
  'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace';
