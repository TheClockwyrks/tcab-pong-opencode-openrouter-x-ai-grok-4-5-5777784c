import {
  COLORS,
  FONT,
  H,
  OBS_A,
  OBS_B,
  PADDLE_HALF,
  W,
} from "./constants";
import type { Ball, Paddle, TrailPoint } from "./physics";

export function setupCanvas(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d")!;
  resizeCanvas(canvas);
  window.addEventListener("resize", () => resizeCanvas(canvas));
  return ctx;
}

export function resizeCanvas(canvas: HTMLCanvasElement): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scale = Math.min(vw / W, vh / H);
  const cssW = Math.floor(W * scale);
  const cssH = Math.floor(H * scale);
  canvas.style.width = cssW + "px";
  canvas.style.height = cssH + "px";
  canvas.width = Math.floor(W * dpr);
  canvas.height = Math.floor(H * dpr);
  // Center with letterbox via margin / absolute centering
  canvas.style.position = "absolute";
  canvas.style.left = "50%";
  canvas.style.top = "50%";
  canvas.style.transform = "translate(-50%, -50%)";
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function glow(
  ctx: CanvasRenderingContext2D,
  color: string,
  blur: number,
): void {
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
}

function clearGlow(ctx: CanvasRenderingContext2D): void {
  ctx.shadowColor = "transparent";
  ctx.shadowBlur = 0;
}

export function drawBackground(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, W, H);
}

export function drawNet(ctx: CanvasRenderingContext2D, alpha = 1): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = COLORS.net;
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 14]);
  ctx.beginPath();
  ctx.moveTo(W / 2, 0);
  ctx.lineTo(W / 2, H);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function drawPaddle(
  ctx: CanvasRenderingContext2D,
  p: Paddle,
  color: string,
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  glow(ctx, color, 18);
  ctx.fillStyle = color;
  drawRoundedRect(ctx, p.x, p.y - PADDLE_HALF, p.w, p.h, 8);
  ctx.fill();
  // second softer glow pass
  glow(ctx, color, 32);
  drawRoundedRect(ctx, p.x, p.y - PADDLE_HALF, p.w, p.h, 8);
  ctx.fill();
  clearGlow(ctx);
  ctx.restore();
}

export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  rect: { x: number; y: number; w: number; h: number },
  alpha = 1,
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  glow(ctx, COLORS.obstacles, 16);
  ctx.fillStyle = COLORS.obstacles;
  drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  glow(ctx, COLORS.obstacles, 28);
  drawRoundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 8);
  ctx.fill();
  clearGlow(ctx);
  ctx.restore();
}

export function drawTrail(
  ctx: CanvasRenderingContext2D,
  trail: TrailPoint[],
  now: number,
  duration: number,
): void {
  if (trail.length < 2) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Soft under-glow path
  ctx.beginPath();
  ctx.moveTo(trail[0].x, trail[0].y);
  for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
  const head = trail[trail.length - 1];
  const tailAge = Math.max(0, Math.min(1, (now - trail[0].t) / duration));
  ctx.strokeStyle = COLORS.ball;
  ctx.globalAlpha = 0.18 * (1 - tailAge * 0.5);
  ctx.lineWidth = 16;
  glow(ctx, COLORS.ball, 18);
  ctx.stroke();
  clearGlow(ctx);

  // Tapering segment stack — continuous comet
  for (let i = 1; i < trail.length; i++) {
    const a = trail[i - 1];
    const b = trail[i];
    const ageA = (now - a.t) / duration;
    const ageB = (now - b.t) / duration;
    const fadeA = 1 - Math.max(0, Math.min(1, ageA));
    const fadeB = 1 - Math.max(0, Math.min(1, ageB));
    const midFade = (fadeA + fadeB) / 2;
    if (midFade <= 0.02) continue;
    const midW = 1.5 + midFade * 18;
    ctx.beginPath();
    ctx.strokeStyle = COLORS.ball;
    ctx.globalAlpha = midFade * 0.7;
    ctx.lineWidth = midW;
    glow(ctx, COLORS.ball, 10 * midFade);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  void head;
  clearGlow(ctx);
  ctx.restore();
}

export function drawBall(
  ctx: CanvasRenderingContext2D,
  ball: Ball,
  alpha = 1,
): void {
  if (!ball.alive && alpha < 1) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  glow(ctx, COLORS.ball, 22);
  ctx.fillStyle = COLORS.ball;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
  ctx.fill();
  glow(ctx, COLORS.ball, 40);
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  clearGlow(ctx);
  ctx.restore();
}

export function drawFieldFurniture(
  ctx: CanvasRenderingContext2D,
  p1: Paddle,
  p2: Paddle,
  ball: Ball,
  trail: TrailPoint[],
  now: number,
  trailDur: number,
  alpha = 1,
  showTrail = true,
): void {
  drawNet(ctx, alpha * 0.9);
  drawObstacle(ctx, OBS_A, alpha);
  drawObstacle(ctx, OBS_B, alpha);
  drawPaddle(ctx, p1, COLORS.paddle1, alpha);
  drawPaddle(ctx, p2, COLORS.paddle2, alpha);
  if (showTrail) drawTrail(ctx, trail, now, trailDur);
  drawBall(ctx, ball, alpha);
}

export function drawScores(
  ctx: CanvasRenderingContext2D,
  s1: number,
  s2: number,
): void {
  ctx.save();
  ctx.font = `700 76px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = COLORS.text;
  ctx.fillText(String(s1).padStart(2, "0"), 520, 36);
  ctx.fillText(String(s2).padStart(2, "0"), 760, 36);
  ctx.restore();
}

export function drawModeLabel(ctx: CanvasRenderingContext2D, mode: string): void {
  ctx.save();
  ctx.font = `500 14px ${FONT}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = COLORS.textDim;
  ctx.letterSpacing = "0.35em";
  ctx.fillText(mode.toUpperCase().split("").join(" "), 28, 28);
  ctx.letterSpacing = "0";
  ctx.restore();
}

export function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  weight = "700",
  tracking = 0,
): void {
  ctx.save();
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (tracking) {
    // letter-space manually
    const chars = text.split("");
    const widths = chars.map((c) => ctx.measureText(c).width);
    const total =
      widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
    let cx = x - total / 2;
    for (let i = 0; i < chars.length; i++) {
      ctx.textAlign = "left";
      ctx.fillText(chars[i], cx, y);
      cx += widths[i] + tracking;
    }
  } else {
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

export function drawMenuItem(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  selected: boolean,
  size = 28,
): void {
  const color = selected ? COLORS.text : COLORS.textDim;
  ctx.save();
  ctx.font = `600 ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  // Letter spaced
  const tracking = size * 0.28;
  const chars = label.split("");
  const widths = chars.map((c) => ctx.measureText(c === " " ? " " : c).width);
  const total =
    widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
  let cx = x - total / 2;
  for (let i = 0; i < chars.length; i++) {
    ctx.textAlign = "left";
    ctx.fillText(chars[i], cx, y);
    cx += widths[i] + tracking;
  }

  if (selected) {
    // triangle markers
    const tri = size * 0.35;
    ctx.fillStyle = COLORS.paddle1;
    // left triangle ▶
    const leftX = x - total / 2 - 36;
    ctx.beginPath();
    ctx.moveTo(leftX, y);
    ctx.lineTo(leftX - tri, y - tri * 0.85);
    ctx.lineTo(leftX - tri, y + tri * 0.85);
    ctx.closePath();
    ctx.fill();
    // right triangle ◀
    const rightX = x + total / 2 + 36;
    ctx.beginPath();
    ctx.moveTo(rightX, y);
    ctx.lineTo(rightX + tri, y - tri * 0.85);
    ctx.lineTo(rightX + tri, y + tri * 0.85);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

export function drawTitleWord(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  const text = "CAROM";
  const size = 120;
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  glow(ctx, COLORS.paddle1, 40);
  ctx.fillStyle = COLORS.paddle1;
  ctx.fillText(text, W / 2, 250);
  glow(ctx, COLORS.paddle1, 70);
  ctx.fillText(text, W / 2, 250);
  clearGlow(ctx);
  ctx.restore();
}

export function drawTagline(ctx: CanvasRenderingContext2D): void {
  drawCenteredText(
    ctx,
    "N E O N   P A D D L E   D U E L",
    W / 2,
    330,
    16,
    COLORS.textDim,
    "500",
  );
}

export function drawHintBar(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.font = `500 13px ${FONT}`;
  ctx.fillStyle = COLORS.textDim;
  ctx.globalAlpha = 0.7;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("▲  ▼  MOVE          ENTER  SELECT", W / 2, H - 48);
  ctx.restore();
}

export function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, 18);
  ctx.fillStyle = COLORS.panel;
  ctx.fill();
  ctx.strokeStyle = COLORS.panelBorder;
  ctx.lineWidth = 2;
  ctx.stroke();
  // soft outer glow
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 40;
  drawRoundedRect(ctx, x, y, w, h, 18);
  ctx.stroke();
  clearGlow(ctx);
  ctx.restore();
}

export function drawCountdown(
  ctx: CanvasRenderingContext2D,
  remaining: number,
): void {
  const n = Math.ceil(remaining);
  if (n <= 0) return;
  ctx.save();
  glow(ctx, COLORS.text, 20);
  ctx.font = `800 96px ${FONT}`;
  ctx.fillStyle = COLORS.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.globalAlpha = 0.85;
  ctx.fillText(String(n), W / 2, H / 2);
  clearGlow(ctx);
  ctx.restore();
}

export function dimOverlay(ctx: CanvasRenderingContext2D, a = 0.55): void {
  ctx.save();
  ctx.fillStyle = `rgba(11, 14, 20, ${a})`;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
