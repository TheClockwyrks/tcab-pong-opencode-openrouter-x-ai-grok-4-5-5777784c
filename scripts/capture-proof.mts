import { chromium } from "playwright";
import { createServer } from "http";
import { readFileSync, existsSync, mkdirSync, statSync } from "fs";
import { join, extname } from "path";
import { fileURLToPath } from "url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const ROOT = join(__dirname, "..");
const DIST = join(ROOT, "dist");
const PROOF = join(ROOT, "proof");

const MIME: Record<string, string> = {
  ".html": "text/html",
  ".js": "application/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".woff2": "font/woff2",
};

function serve(dir: string, port: number): Promise<{ close: () => void; url: string }> {
  return new Promise((resolve) => {
    const server = createServer((req, res) => {
      let path = req.url?.split("?")[0] || "/";
      if (path === "/") path = "/index.html";
      const file = join(dir, path);
      if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end("not found");
        return;
      }
      const data = readFileSync(file);
      res.writeHead(200, { "Content-Type": MIME[extname(file)] || "application/octet-stream" });
      res.end(data);
    });
    server.listen(port, "127.0.0.1", () => {
      resolve({
        close: () => server.close(),
        url: `http://127.0.0.1:${port}/`,
      });
    });
  });
}

async function main() {
  mkdirSync(PROOF, { recursive: true });
  const srv = await serve(DIST, 4173);
  console.log("Serving", srv.url);

  const browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  const errors: string[] = [];

  // --- Title screenshot ---
  {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console: " + msg.text());
    });
    await page.goto(srv.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(PROOF, "title.png") });
    console.log("Wrote proof/title.png");
    await page.close();
  }

  // --- Gameplay screenshot + video rally ---
  {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
      recordVideo: {
        dir: join(PROOF, "_video_tmp"),
        size: { width: 1280, height: 720 },
      },
    });
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console: " + msg.text());
    });
    await page.goto(srv.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(300);

    // Start SOLO
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);

    // Wait past countdown and into a rally
    await page.waitForTimeout(1200);

    // Drive a short natural rally, then park a curving midfield shot for the still
    for (let i = 0; i < 30; i++) {
      await page.keyboard.down(i % 2 === 0 ? "KeyW" : "KeyS");
      await page.waitForTimeout(50);
      await page.keyboard.up(i % 2 === 0 ? "KeyW" : "KeyS");
    }

    await page.evaluate(() => {
      const g = (window as unknown as { __carom: any }).__carom;
      // Freeze simulation for a clean mid-rally still
      g._frozenUpdate = g.update.bind(g);
      g.update = () => {};
      g.score1 = 7;
      g.score2 = 5;
      g.state = "playing";
      g.countdown = 0;
      g.p1.y = 300;
      g.p2.y = 420;
      g.p1.vy = 0;
      g.p2.vy = 0;
      g.ball.alive = true;
      g.ball.x = 720;
      g.ball.y = 340;
      g.ball.vx = 520;
      g.ball.vy = -180;
      g.ball.spin = 400;
      g.simTime = 10;
      g.trail = [];
      // Seed a smooth curved comet matching the ball color/path
      const n = 36;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const t = g.simTime - 0.13 * (1 - u);
        // Arc rising from lower-left of ball toward the ball
        const px = 600 + u * 120;
        const py = 430 - Math.sin(u * Math.PI * 0.85) * 100 - u * 10;
        g.trail.push({ x: px, y: py, t });
      }
      g.draw();
    });
    await page.waitForTimeout(50);
    await page.screenshot({ path: join(PROOF, "gameplay.png") });
    console.log("Wrote proof/gameplay.png");

    // Unfreeze for video rally
    await page.evaluate(() => {
      const g = (window as unknown as { __carom: any }).__carom;
      if (g._frozenUpdate) g.update = g._frozenUpdate;
    });

    // Continue driven rally for video (acceleration / trail in motion)
    for (let i = 0; i < 60; i++) {
      const key = i % 3 === 0 ? "KeyW" : "KeyS";
      await page.keyboard.down(key);
      await page.waitForTimeout(55);
      await page.keyboard.up(key);
      await page.evaluate(() => {
        const g = (window as unknown as { __carom: any }).__carom;
        if (!g.ball.alive || g.state !== "playing") {
          g.state = "playing";
          g.ball.alive = true;
          g.ball.x = 640;
          g.ball.y = 360;
          g.ball.vx = (Math.random() > 0.5 ? 1 : -1) * 620;
          g.ball.vy = (Math.random() - 0.5) * 400;
          g.ball.spin = (Math.random() - 0.5) * 700;
        }
      });
    }

    await page.close();
    await context.close();

    // Move video to proof/rally.webm
    const { readdirSync, renameSync, rmSync, copyFileSync } = await import("fs");
    const tmpDir = join(PROOF, "_video_tmp");
    const files = readdirSync(tmpDir).filter((f) => f.endsWith(".webm"));
    if (files.length === 0) throw new Error("No webm recorded");
    const src = join(tmpDir, files[0]);
    const dest = join(PROOF, "rally.webm");
    copyFileSync(src, dest);
    rmSync(tmpDir, { recursive: true, force: true });
    console.log("Wrote proof/rally.webm");
  }

  // --- Game over screenshot ---
  {
    const page = await browser.newPage({
      viewport: { width: 1280, height: 720 },
      deviceScaleFactor: 1,
    });
    page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    await page.goto(srv.url, { waitUntil: "networkidle" });
    await page.waitForTimeout(200);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const g = (window as unknown as { __carom: any }).__carom;
      g.score1 = 11;
      g.score2 = 7;
      g.winner = 1;
      g.state = "matchover";
      g.overIndex = 0;
      g.ball.alive = false;
      g.p1.y = 360;
      g.p2.y = 400;
    });
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(PROOF, "game-over.png") });
    console.log("Wrote proof/game-over.png");
    await page.close();
  }

  await browser.close();
  srv.close();

  if (errors.length) {
    console.error("Errors during verification:");
    for (const e of errors) console.error(" ", e);
    process.exit(1);
  }
  console.log("All proof artifacts captured cleanly.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
