# Carom

Neon top-down paddle duel — two paddles, a spinning ball, and twin bank-shot
obstacles. Shape angles with **spin**, not just blocks.

## Install

```bash
npm ci
```

## Development

```bash
npm run dev
```

Open the URL Vite prints (usually `http://localhost:5173`).

## Production build

```bash
npm run build
```

Static output lands in `dist/`. Serve it with any static file server:

```bash
npx serve dist
# or: python -m http.server -d dist
```

## Controls

| Context | Keys |
| --- | --- |
| Menus | `↑`/`↓` or `W`/`S` select, `Enter`/`Space` confirm, `Esc` back |
| Solo | `W`/`S` or `↑`/`↓` move left paddle |
| Versus | P1: `W`/`S` · P2: `↑`/`↓` |
| In match | `Esc` or `P` pause |
| Anywhere | `M` mute/unmute |

## How to play

- First to **11**, win by **2**.
- Striking the ball with a moving paddle imparts **spin** that curves its flight.
- Bank off the amber mid-field obstacles.
- Score by sending the ball past the far paddle.

## Stack

TypeScript, Canvas 2D, Vite. No backend, no assets fetched at runtime.
