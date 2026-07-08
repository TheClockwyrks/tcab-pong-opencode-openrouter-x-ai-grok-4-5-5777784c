import {
  AI_DEADZONE,
  AI_REACTION,
  AI_SPEED,
  BALL_R,
  H,
  OBS_A,
  OBS_B,
  PADDLE1_X,
  PADDLE2_X,
  PADDLE_H,
  PADDLE_HALF,
  PADDLE_SPEED,
  PADDLE_W,
  PADDLE_Y_MAX,
  PADDLE_Y_MIN,
  PHYSICS_DT,
  SERVE_SPEED,
  SPEED_CAP,
  SPEED_MULT,
  SPIN_FACTOR,
  SPIN_HALF_LIFE,
  SPIN_MAX,
  TRAIL_DURATION,
  W,
} from "./constants";

export interface Paddle {
  x: number;
  y: number;
  vy: number;
  w: number;
  h: number;
}

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  spin: number;
  r: number;
  alive: boolean;
}

export interface TrailPoint {
  x: number;
  y: number;
  t: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type CollisionKind = "wall" | "paddle" | "obstacle" | "score1" | "score2" | null;

export function makePaddle(side: "left" | "right"): Paddle {
  return {
    x: side === "left" ? PADDLE1_X : PADDLE2_X,
    y: H / 2,
    vy: 0,
    w: PADDLE_W,
    h: PADDLE_H,
  };
}

export function makeBall(): Ball {
  return {
    x: W / 2,
    y: H / 2,
    vx: 0,
    vy: 0,
    spin: 0,
    r: BALL_R,
    alive: true,
  };
}

export function clampPaddleY(y: number): number {
  return Math.max(PADDLE_Y_MIN, Math.min(PADDLE_Y_MAX, y));
}

export function movePaddle(p: Paddle, dir: number, speed: number, dt: number): void {
  p.vy = dir === 0 ? 0 : dir * speed;
  if (dir !== 0) {
    p.y = clampPaddleY(p.y + p.vy * dt);
  }
}

/** Serve toward target side: -1 left (player one receives), +1 right. */
export function serveBall(ball: Ball, toward: -1 | 1): void {
  // Fixed non-random serve within ±30° of horizontal, never perfectly flat.
  const theta = (18 * Math.PI) / 180;
  const speed = SERVE_SPEED;
  ball.x = W / 2;
  ball.y = H / 2;
  ball.vx = toward * speed * Math.cos(theta);
  ball.vy = toward === -1 ? speed * Math.sin(theta) * 0.45 : -speed * Math.sin(theta) * 0.45;
  ball.spin = 0;
  ball.alive = true;
}

function circleAabbOverlap(
  cx: number,
  cy: number,
  r: number,
  rect: Rect,
): { hit: boolean; nx: number; ny: number; pen: number } {
  const nearestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
  const nearestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
  const dx = cx - nearestX;
  const dy = cy - nearestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) return { hit: false, nx: 0, ny: 0, pen: 0 };
  const dist = Math.sqrt(distSq) || 0.0001;
  // Prefer face normal by penetration depth if center is inside
  if (cx > rect.x && cx < rect.x + rect.w && cy > rect.y && cy < rect.y + rect.h) {
    const left = cx - rect.x;
    const right = rect.x + rect.w - cx;
    const top = cy - rect.y;
    const bottom = rect.y + rect.h - cy;
    const m = Math.min(left, right, top, bottom);
    if (m === left) return { hit: true, nx: -1, ny: 0, pen: left + r };
    if (m === right) return { hit: true, nx: 1, ny: 0, pen: right + r };
    if (m === top) return { hit: true, nx: 0, ny: -1, pen: top + r };
    return { hit: true, nx: 0, ny: 1, pen: bottom + r };
  }
  return { hit: true, nx: dx / dist, ny: dy / dist, pen: r - dist };
}

function resolveAabb(
  ball: Ball,
  rect: Rect,
  preserveSpin: boolean,
): boolean {
  const o = circleAabbOverlap(ball.x, ball.y, ball.r, rect);
  if (!o.hit) return false;
  // Reflect velocity about normal
  const vn = ball.vx * o.nx + ball.vy * o.ny;
  if (vn < 0) {
    ball.vx -= 2 * vn * o.nx;
    ball.vy -= 2 * vn * o.ny;
  }
  ball.x += o.nx * o.pen;
  ball.y += o.ny * o.pen;
  void preserveSpin;
  return true;
}

function paddleRect(p: Paddle): Rect {
  return { x: p.x, y: p.y - PADDLE_HALF, w: p.w, h: p.h };
}

export function hitPaddle(ball: Ball, paddle: Paddle, side: "left" | "right"): boolean {
  const rect = paddleRect(paddle);
  const o = circleAabbOverlap(ball.x, ball.y, ball.r, rect);
  if (!o.hit) return false;

  // Only count hits coming from the field side (approaching paddle)
  if (side === "left" && ball.vx > 0) return false;
  if (side === "right" && ball.vx < 0) return false;

  let offset = (ball.y - paddle.y) / 55;
  offset = Math.max(-1, Math.min(1, offset));
  const theta = offset * ((55 * Math.PI) / 180);

  let speed = Math.hypot(ball.vx, ball.vy);
  speed = Math.min(speed * SPEED_MULT, SPEED_CAP);

  const dir = side === "left" ? 1 : -1;
  ball.vx = dir * speed * Math.cos(theta);
  ball.vy = speed * Math.sin(theta);

  ball.spin += paddle.vy * SPIN_FACTOR;
  ball.spin = Math.max(-SPIN_MAX, Math.min(SPIN_MAX, ball.spin));

  // Push out so we don't re-collide immediately
  if (side === "left") {
    ball.x = paddle.x + paddle.w + ball.r + 0.5;
  } else {
    ball.x = paddle.x - ball.r - 0.5;
  }
  return true;
}

export interface StepResult {
  event: CollisionKind;
}

export function stepPhysics(
  ball: Ball,
  p1: Paddle,
  p2: Paddle,
  dt: number = PHYSICS_DT,
): StepResult {
  if (!ball.alive) return { event: null };

  // Spin lateral acceleration perpendicular to velocity
  const sp = Math.hypot(ball.vx, ball.vy);
  if (sp > 1e-6 && Math.abs(ball.spin) > 1e-3) {
    // Perpendicular unit: rotate (vx,vy) by 90° — sign of spin picks side
    // a = spin_mag * perpendicular unit
    // Convention: positive spin curves "left" relative to travel (same as +cross product z)
    const ux = ball.vx / sp;
    const uy = ball.vy / sp;
    // left normal = (-uy, ux)
    const ax = -uy * ball.spin;
    const ay = ux * ball.spin;
    ball.vx += ax * dt;
    ball.vy += ay * dt;
  }

  // Exponential spin decay: half every 0.8s
  ball.spin *= Math.pow(0.5, dt / SPIN_HALF_LIFE);

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Top / bottom walls
  if (ball.y - ball.r < 0) {
    ball.y = ball.r;
    ball.vy = Math.abs(ball.vy);
    return { event: "wall" };
  }
  if (ball.y + ball.r > H) {
    ball.y = H - ball.r;
    ball.vy = -Math.abs(ball.vy);
    return { event: "wall" };
  }

  // Obstacles
  if (resolveAabb(ball, OBS_A, true) || resolveAabb(ball, OBS_B, true)) {
    return { event: "obstacle" };
  }

  // Paddles
  if (hitPaddle(ball, p1, "left")) return { event: "paddle" };
  if (hitPaddle(ball, p2, "right")) return { event: "paddle" };

  // Goals
  if (ball.x + ball.r < 0) {
    ball.alive = false;
    return { event: "score2" };
  }
  if (ball.x - ball.r > W) {
    ball.alive = false;
    return { event: "score1" };
  }

  return { event: null };
}

export function integrateTrail(
  trail: TrailPoint[],
  ball: Ball,
  time: number,
): void {
  if (ball.alive) {
    trail.push({ x: ball.x, y: ball.y, t: time });
  }
  const cutoff = time - TRAIL_DURATION;
  while (trail.length && trail[0].t < cutoff) trail.shift();
  // Cap length
  if (trail.length > 64) trail.splice(0, trail.length - 64);
}

// --- AI ---

export interface AIState {
  targetY: number;
  delayTimer: number;
  lastBallX: number;
}

export function makeAI(): AIState {
  return { targetY: H / 2, delayTimer: 0, lastBallX: W / 2 };
}

export function updateAI(
  ai: AIState,
  paddle: Paddle,
  ball: Ball,
  dt: number,
): void {
  const ballTowardAI = ball.vx > 0;
  if (ballTowardAI && ball.alive) {
    ai.delayTimer += dt;
    if (ai.delayTimer >= AI_REACTION) {
      ai.targetY = ball.y;
      ai.delayTimer = 0;
    }
  } else {
    ai.targetY = H / 2;
    ai.delayTimer = 0;
  }

  const dy = ai.targetY - paddle.y;
  let dir = 0;
  if (dy > AI_DEADZONE) dir = 1;
  else if (dy < -AI_DEADZONE) dir = -1;

  movePaddle(paddle, dir, AI_SPEED, dt);
}

export { PADDLE_SPEED };
