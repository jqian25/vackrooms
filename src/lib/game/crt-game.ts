export const CRT_GAME_SECONDS = 20;
export const CRT_DOT_RADIUS = 42;

export interface CrtDot {
  x: number;
  y: number;
}

export function placeDot(
  width: number,
  height: number,
  random = Math.random,
): CrtDot {
  const pad = CRT_DOT_RADIUS + 8;
  const w = Math.max(width, pad * 2 + 1);
  const h = Math.max(height, pad * 2 + 1);
  return {
    x: pad + random() * (w - pad * 2),
    y: pad + random() * (h - pad * 2),
  };
}

export function hitsDot(
  x: number,
  y: number,
  dot: CrtDot,
  radius = CRT_DOT_RADIUS,
) {
  const dx = x - dot.x;
  const dy = y - dot.y;
  return dx * dx + dy * dy <= radius * radius;
}

type Phase = "attract" | "play" | "done";

/** A tap game drawn on the CRT glass. Dispose stops its frame loop. */
export function mountCrtGame(host: HTMLElement) {
  const root = document.createElement("div");
  root.className = "crt-game";
  const header = document.createElement("div");
  header.className = "crt-game-bar";
  const title = document.createElement("strong");
  title.textContent = "信号点";
  const status = document.createElement("span");
  header.append(title, status);
  const canvas = document.createElement("canvas");
  canvas.setAttribute("aria-label", "信号点游戏画面");
  const start = document.createElement("button");
  start.type = "button";
  start.textContent = "开始";
  root.append(header, canvas, start);
  host.append(root);

  let phase: Phase = "attract";
  let score = 0;
  let left = CRT_GAME_SECONDS;
  let dot = placeDot(320, 240);
  let frame = 0;
  let last = 0;
  let disposed = false;

  const paint = () => {
    const width = canvas.clientWidth || 320;
    const height = canvas.clientHeight || 240;
    if (dot.x > width - 8 || dot.y > height - 8) dot = placeDot(width, height);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    const context = canvas.getContext("2d");
    if (!context) return;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.fillStyle = "#10210f";
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#1c3a1c";
    for (let y = 12; y < height; y += 18) context.fillRect(0, y, width, 1);
    const pulse = phase === "attract" ? 1 + Math.sin(performance.now() / 280) * 0.08 : 1;
    context.beginPath();
    context.arc(dot.x, dot.y, CRT_DOT_RADIUS * pulse, 0, Math.PI * 2);
    context.fillStyle = phase === "done" ? "#6d8a55" : "#d6f58a";
    context.fill();
    context.lineWidth = 4;
    context.strokeStyle = "#f4ffe0";
    context.stroke();
    if (phase === "attract") {
      context.fillStyle = "#e7ffc4";
      context.font = "700 36px monospace";
      context.textAlign = "center";
      context.fillText("点屏幕开始", width / 2, height / 2);
    }
    if (phase === "done") {
      context.fillStyle = "#e7ffc4";
      context.font = "700 40px monospace";
      context.textAlign = "center";
      context.fillText(`得分 ${score}`, width / 2, height / 2);
    }
  };

  const sync = () => {
    if (phase === "play") status.textContent = `${Math.ceil(left)} 秒 · ${score} 分`;
    else if (phase === "done") status.textContent = `结束 · ${score} 分`;
    else status.textContent = "点圆点得分";
    start.textContent = phase === "done" ? "再来一局" : "开始";
    start.hidden = phase === "play";
  };

  const begin = () => {
    phase = "play";
    score = 0;
    left = CRT_GAME_SECONDS;
    dot = placeDot(canvas.clientWidth || 320, canvas.clientHeight || 240);
    sync();
  };

  const tick = (now: number) => {
    if (disposed) return;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
    last = now;
    if (phase === "play") {
      left = Math.max(0, left - dt);
      if (left === 0) {
        phase = "done";
        sync();
      } else status.textContent = `${Math.ceil(left)} 秒 · ${score} 分`;
    }
    paint();
    frame = requestAnimationFrame(tick);
  };

  const onPointer = (event: PointerEvent) => {
    event.preventDefault();
    if (phase !== "play") {
      begin();
      return;
    }
    const box = canvas.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * (canvas.clientWidth || box.width);
    const y = ((event.clientY - box.top) / box.height) * (canvas.clientHeight || box.height);
    if (!hitsDot(x, y, dot)) return;
    score += 1;
    dot = placeDot(canvas.clientWidth || 320, canvas.clientHeight || 240);
    sync();
  };

  start.addEventListener("click", begin);
  canvas.addEventListener("pointerdown", onPointer);
  sync();
  frame = requestAnimationFrame(tick);

  return () => {
    disposed = true;
    cancelAnimationFrame(frame);
    start.removeEventListener("click", begin);
    canvas.removeEventListener("pointerdown", onPointer);
    root.remove();
  };
}
