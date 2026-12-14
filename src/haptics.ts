// Vibrazione: Android con navigator.vibrate (pattern per evento), iPhone (iOS 18+) con l'interruttore nascosto:
// un <input type="checkbox" switch> cliccato da una <label> fa il "tick" di sistema. Funziona solo dentro un gesto.

const canVibrate = typeof navigator !== "undefined" && "vibrate" in navigator;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let label: HTMLLabelElement | null = null;

function iosTick() {
  if (!label) {
    label = document.createElement("label");
    label.setAttribute("aria-hidden", "true");
    label.style.cssText = "position:fixed;left:-200px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.setAttribute("switch", "");
    input.tabIndex = -1;
    label.appendChild(input);
    document.body.appendChild(label);
  }
  label.click();
}

const PATTERN = {
  place: 8,
  perfect: 14,
  cut: 22,
  gold: [18, 40, 28],
  record: [12, 30, 12, 30, 24],
  die: [40, 40, 70],
} as const;
export type Buzz = keyof typeof PATTERN;

export function buzz(kind: Buzz) {
  try {
    if (canVibrate) navigator.vibrate(PATTERN[kind] as number | number[]);
    else if (isIOS && kind !== "place") iosTick();
  } catch {
    /* niente vibrazione */
  }
}
