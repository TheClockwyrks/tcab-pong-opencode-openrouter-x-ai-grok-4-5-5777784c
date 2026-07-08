export type Keys = Record<string, boolean>;

export function createKeys(): Keys {
  return {};
}

export function bindInput(keys: Keys): () => void {
  const down = (e: KeyboardEvent) => {
    keys[e.code] = true;
    if (
      e.code === "ArrowUp" ||
      e.code === "ArrowDown" ||
      e.code === "Space" ||
      e.code === "KeyW" ||
      e.code === "KeyS" ||
      e.code === "KeyP" ||
      e.code === "Escape" ||
      e.code === "Enter"
    ) {
      e.preventDefault();
    }
  };
  const up = (e: KeyboardEvent) => {
    keys[e.code] = false;
  };
  const blur = () => {
    for (const k of Object.keys(keys)) keys[k] = false;
  };
  window.addEventListener("keydown", down);
  window.addEventListener("keyup", up);
  window.addEventListener("blur", blur);
  return () => {
    window.removeEventListener("keydown", down);
    window.removeEventListener("keyup", up);
    window.removeEventListener("blur", blur);
  };
}

export function consumePress(keys: Keys, pressed: Keys, code: string): boolean {
  if (keys[code] && !pressed[code]) {
    pressed[code] = true;
    return true;
  }
  if (!keys[code]) pressed[code] = false;
  return false;
}

export function anyPress(
  keys: Keys,
  pressed: Keys,
  codes: string[],
): boolean {
  for (const c of codes) {
    if (consumePress(keys, pressed, c)) return true;
  }
  return false;
}
