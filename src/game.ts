import {
  COUNTDOWN_S,
  H,
  PADDLE_SPEED,
  PHYSICS_DT,
  TRAIL_DURATION,
  W,
  WIN_MARGIN,
  WIN_SCORE,
  COLORS,
  FONT,
} from "./constants";
import {
  anyPress,
  bindInput,
  consumePress,
  createKeys,
  type Keys,
} from "./input";
import {
  makeAI,
  makeBall,
  makePaddle,
  movePaddle,
  serveBall,
  stepPhysics,
  integrateTrail,
  updateAI,
  type AIState,
  type Ball,
  type Paddle,
  type TrailPoint,
} from "./physics";
import {
  dimOverlay,
  drawBackground,
  drawCountdown,
  drawFieldFurniture,
  drawHintBar,
  drawMenuItem,
  drawModeLabel,
  drawPanel,
  drawScores,
  drawTagline,
  drawTitleWord,
  setupCanvas,
} from "./render";
import * as audio from "./audio";

export type GameState =
  | "title"
  | "howto"
  | "countdown"
  | "playing"
  | "paused"
  | "matchover";

export type Mode = "solo" | "versus";

const MENU_ITEMS = ["SOLO", "VERSUS", "HOW TO PLAY"] as const;
const PAUSE_ITEMS = ["RESUME", "RESTART", "QUIT TO MENU"] as const;
const OVER_ITEMS = ["PLAY AGAIN", "MENU"] as const;

export class Game {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  keys: Keys;
  pressed: Keys;
  unbind: () => void;

  state: GameState = "title";
  mode: Mode = "solo";
  menuIndex = 0;
  pauseIndex = 0;
  overIndex = 0;

  p1: Paddle = makePaddle("left");
  p2: Paddle = makePaddle("right");
  ball: Ball = makeBall();
  ai: AIState = makeAI();
  trail: TrailPoint[] = [];

  score1 = 0;
  score2 = 0;
  serveToward: -1 | 1 = -1; // first serve toward player one
  countdown = COUNTDOWN_S;
  winner: 1 | 2 | null = null;

  accum = 0;
  lastTs = 0;
  simTime = 0;
  running = false;

  // Dimmed actors for title/howto decoration
  decorP1 = makePaddle("left");
  decorP2 = makePaddle("right");
  decorBall = makeBall();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = setupCanvas(canvas);
    this.keys = createKeys();
    this.pressed = createKeys();
    this.unbind = bindInput(this.keys);
    this.resetDecor();
  }

  resetDecor(): void {
    this.decorP1.y = 360;
    this.decorP2.y = 400;
    this.decorBall.x = 640;
    this.decorBall.y = 340;
    this.decorBall.alive = true;
  }

  start(): void {
    this.running = true;
    this.lastTs = performance.now();
    const loop = (ts: number) => {
      if (!this.running) return;
      const frameDt = Math.min(0.05, (ts - this.lastTs) / 1000);
      this.lastTs = ts;
      this.update(frameDt);
      this.draw();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  startMatch(mode: Mode): void {
    this.mode = mode;
    this.score1 = 0;
    this.score2 = 0;
    this.winner = null;
    this.p1 = makePaddle("left");
    this.p2 = makePaddle("right");
    this.ball = makeBall();
    this.ai = makeAI();
    this.trail = [];
    this.serveToward = -1;
    this.beginCountdown();
  }

  beginCountdown(): void {
    this.ball = makeBall();
    this.trail = [];
    this.countdown = COUNTDOWN_S;
    this.state = "countdown";
    this.p1.vy = 0;
    this.p2.vy = 0;
  }

  doServe(): void {
    serveBall(this.ball, this.serveToward);
    this.state = "playing";
  }

  onPoint(scorer: 1 | 2): void {
    if (scorer === 1) this.score1++;
    else this.score2++;
    audio.sfxScore();

    if (
      (this.score1 >= WIN_SCORE || this.score2 >= WIN_SCORE) &&
      Math.abs(this.score1 - this.score2) >= WIN_MARGIN
    ) {
      this.winner = this.score1 > this.score2 ? 1 : 2;
      this.state = "matchover";
      this.overIndex = 0;
      return;
    }

    // Receiver is the player who was scored on
    this.serveToward = scorer === 1 ? 1 : -1;
    this.beginCountdown();
  }

  update(frameDt: number): void {
    this.handleMenuInput();

    if (this.state === "countdown") {
      this.updatePaddles(frameDt, false);
      this.countdown -= frameDt;
      if (this.countdown <= 0) this.doServe();
      return;
    }

    if (this.state === "playing") {
      this.updatePaddles(frameDt, true);
      this.accum += frameDt;
      let lastEvent: string | null = null;
      while (this.accum >= PHYSICS_DT) {
        this.accum -= PHYSICS_DT;
        this.simTime += PHYSICS_DT;
        const r = stepPhysics(this.ball, this.p1, this.p2, PHYSICS_DT);
        integrateTrail(this.trail, this.ball, this.simTime);
        if (r.event === "paddle") audio.sfxPaddle();
        if (r.event === "wall" || r.event === "obstacle") audio.sfxWall();
        if (r.event === "score1") {
          lastEvent = "score1";
          break;
        }
        if (r.event === "score2") {
          lastEvent = "score2";
          break;
        }
      }
      if (lastEvent === "score1") this.onPoint(1);
      if (lastEvent === "score2") this.onPoint(2);
    }
  }

  updatePaddles(dt: number, includeAI: boolean): void {
    // Player one
    let d1 = 0;
    if (this.mode === "versus") {
      if (this.keys["KeyW"]) d1 -= 1;
      if (this.keys["KeyS"]) d1 += 1;
    } else {
      if (this.keys["KeyW"] || this.keys["ArrowUp"]) d1 -= 1;
      if (this.keys["KeyS"] || this.keys["ArrowDown"]) d1 += 1;
    }
    movePaddle(this.p1, d1, PADDLE_SPEED, dt);

    if (this.mode === "versus") {
      let d2 = 0;
      if (this.keys["ArrowUp"]) d2 -= 1;
      if (this.keys["ArrowDown"]) d2 += 1;
      movePaddle(this.p2, d2, PADDLE_SPEED, dt);
    } else if (includeAI) {
      updateAI(this.ai, this.p2, this.ball, dt);
    } else {
      this.p2.vy = 0;
    }
  }

  handleMenuInput(): void {
    const up = () =>
      anyPress(this.keys, this.pressed, ["ArrowUp", "KeyW"]);
    const down = () =>
      anyPress(this.keys, this.pressed, ["ArrowDown", "KeyS"]);
    const confirm = () =>
      anyPress(this.keys, this.pressed, ["Enter", "Space"]);
    const back = () => consumePress(this.keys, this.pressed, "Escape");
    const pauseKey = () =>
      anyPress(this.keys, this.pressed, ["Escape", "KeyP"]);

    // Mute toggle anytime
    if (consumePress(this.keys, this.pressed, "KeyM")) {
      audio.toggleMute();
    }

    if (this.state === "title") {
      if (up()) {
        this.menuIndex = (this.menuIndex + MENU_ITEMS.length - 1) % MENU_ITEMS.length;
        audio.unlockAudio();
        audio.sfxSelect();
      }
      if (down()) {
        this.menuIndex = (this.menuIndex + 1) % MENU_ITEMS.length;
        audio.unlockAudio();
        audio.sfxSelect();
      }
      if (confirm()) {
        audio.unlockAudio();
        audio.sfxConfirm();
        const item = MENU_ITEMS[this.menuIndex];
        if (item === "SOLO") this.startMatch("solo");
        else if (item === "VERSUS") this.startMatch("versus");
        else this.state = "howto";
      }
      return;
    }

    if (this.state === "howto") {
      if (back() || confirm()) {
        audio.sfxSelect();
        this.state = "title";
      }
      return;
    }

    if (this.state === "playing" || this.state === "countdown") {
      if (pauseKey()) {
        this.state = "paused";
        this.pauseIndex = 0;
        audio.sfxSelect();
      }
      return;
    }

    if (this.state === "paused") {
      if (up()) {
        this.pauseIndex =
          (this.pauseIndex + PAUSE_ITEMS.length - 1) % PAUSE_ITEMS.length;
        audio.sfxSelect();
      }
      if (down()) {
        this.pauseIndex = (this.pauseIndex + 1) % PAUSE_ITEMS.length;
        audio.sfxSelect();
      }
      if (confirm()) {
        audio.sfxConfirm();
        const item = PAUSE_ITEMS[this.pauseIndex];
        if (item === "RESUME") this.state = this.countdown > 0 ? "countdown" : "playing";
        else if (item === "RESTART") this.startMatch(this.mode);
        else {
          this.state = "title";
          this.resetDecor();
        }
      }
      if (back()) {
        this.state = this.countdown > 0 ? "countdown" : "playing";
      }
      return;
    }

    if (this.state === "matchover") {
      if (up()) {
        this.overIndex = (this.overIndex + OVER_ITEMS.length - 1) % OVER_ITEMS.length;
        audio.sfxSelect();
      }
      if (down()) {
        this.overIndex = (this.overIndex + 1) % OVER_ITEMS.length;
        audio.sfxSelect();
      }
      if (confirm()) {
        audio.sfxConfirm();
        if (OVER_ITEMS[this.overIndex] === "PLAY AGAIN") this.startMatch(this.mode);
        else {
          this.state = "title";
          this.resetDecor();
        }
      }
    }
  }

  draw(): void {
    const ctx = this.ctx;
    drawBackground(ctx);

    if (this.state === "title") {
      drawFieldFurniture(
        ctx,
        this.decorP1,
        this.decorP2,
        this.decorBall,
        [],
        0,
        TRAIL_DURATION,
        0.22,
        false,
      );
      drawTitleWord(ctx);
      drawTagline(ctx);
      const baseY = 420;
      MENU_ITEMS.forEach((item, i) => {
        drawMenuItem(ctx, item, W / 2, baseY + i * 52, i === this.menuIndex, 26);
      });
      drawHintBar(ctx);
      return;
    }

    if (this.state === "howto") {
      drawFieldFurniture(
        ctx,
        this.decorP1,
        this.decorP2,
        this.decorBall,
        [],
        0,
        TRAIL_DURATION,
        0.15,
        false,
      );
      dimOverlay(ctx, 0.4);
      drawPanel(ctx, W / 2 - 340, 110, 680, 500);
      ctx.save();
      ctx.font = `600 22px ${FONT}`;
      ctx.fillStyle = COLORS.text;
      ctx.textAlign = "center";
      ctx.fillText("HOW TO PLAY", W / 2, 160);
      ctx.font = `500 16px ${FONT}`;
      ctx.fillStyle = COLORS.textDim;
      ctx.textAlign = "left";
      const lines = [
        "SOLO     W/S or ↑/↓  — move your paddle",
        "VERSUS   P1: W/S     P2: ↑/↓",
        "PAUSE    Esc or P",
        "",
        "SCORE by sending the ball past the opponent.",
        "First to 11, win by 2.",
        "",
        "SPIN — swipe the paddle as you hit to curve",
        "the ball. Stationary hits fly straight.",
        "",
        "Bank shots off the amber obstacles.",
        "Shape angles. Wrong-foot your rival.",
      ];
      let y = 210;
      for (const line of lines) {
        ctx.fillText(line, W / 2 - 280, y);
        y += 28;
      }
      ctx.textAlign = "center";
      ctx.fillStyle = COLORS.paddle1;
      ctx.fillText("ESC / ENTER  —  BACK", W / 2, 560);
      ctx.restore();
      return;
    }

    // Match field (playing / countdown / paused / matchover)
    const fieldAlpha = this.state === "matchover" ? 0.28 : 1;
    drawFieldFurniture(
      ctx,
      this.p1,
      this.p2,
      this.ball,
      this.trail,
      this.simTime,
      TRAIL_DURATION,
      fieldAlpha,
      this.state !== "matchover",
    );

    if (this.state !== "matchover") {
      drawScores(ctx, this.score1, this.score2);
      drawModeLabel(ctx, this.mode === "solo" ? "SOLO" : "VERSUS");
    }

    if (this.state === "countdown") {
      drawCountdown(ctx, this.countdown);
    }

    if (this.state === "paused") {
      dimOverlay(ctx, 0.5);
      drawPanel(ctx, W / 2 - 220, H / 2 - 160, 440, 320);
      ctx.save();
      ctx.font = `600 18px ${FONT}`;
      ctx.fillStyle = COLORS.textDim;
      ctx.textAlign = "center";
      ctx.fillText("P A U S E D", W / 2, H / 2 - 100);
      PAUSE_ITEMS.forEach((item, i) => {
        drawMenuItem(ctx, item, W / 2, H / 2 - 20 + i * 52, i === this.pauseIndex, 24);
      });
      ctx.restore();
    }

    if (this.state === "matchover") {
      dimOverlay(ctx, 0.5);
      drawPanel(ctx, W / 2 - 280, H / 2 - 200, 560, 400);
      ctx.save();
      ctx.font = `500 14px ${FONT}`;
      ctx.fillStyle = COLORS.textDim;
      ctx.textAlign = "center";
      ctx.fillText("M A T C H   O V E R", W / 2, H / 2 - 140);

      const winColor = this.winner === 1 ? COLORS.paddle1 : COLORS.paddle2;
      const winLabel = this.winner === 1 ? "PLAYER ONE" : "PLAYER TWO";
      ctx.font = `800 42px ${FONT}`;
      ctx.fillStyle = winColor;
      ctx.shadowColor = winColor;
      ctx.shadowBlur = 28;
      ctx.fillText(winLabel, W / 2, H / 2 - 70);
      ctx.fillText("WINS", W / 2, H / 2 - 20);
      ctx.shadowBlur = 0;

      ctx.font = `700 36px ${FONT}`;
      ctx.fillStyle = COLORS.text;
      ctx.fillText(`${this.score1}  —  ${this.score2}`, W / 2, H / 2 + 50);

      OVER_ITEMS.forEach((item, i) => {
        drawMenuItem(ctx, item, W / 2, H / 2 + 120 + i * 48, i === this.overIndex, 22);
      });
      ctx.restore();
    }
  }
}
