// The live stream drawn as a 3D time ribbon on a canvas.
// Events land at "now" (front) and drift back into depth over WINDOW seconds.
// Colours come from the CSS tokens, so the ribbon follows light and dark mode.

const WINDOW = 300; // seconds of history on the ribbon
const GRID = 60; // a grid line every minute

export function createRibbon(canvas, tip, { label }) {
  const ctx = canvas.getContext("2d");
  const events = []; // { t, name, data, clock }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let colors = readColors();
  let yaw = 0.45, yawGoal = 0.45, dragX = null, hover = null, raf = 0, turned = false;

  function readColors() {
    const s = getComputedStyle(document.documentElement);
    const v = (n) => s.getPropertyValue(n).trim();
    return { text: v("--text"), muted: v("--muted"), accent: v("--accent"), band: v("--band"), edge: v("--band-edge"), grid: v("--grid") };
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "touch") return; // let touch scroll the page
    dragX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointerup", () => (dragX = null));
  canvas.addEventListener("pointermove", (e) => {
    const r = canvas.getBoundingClientRect();
    if (dragX !== null) {
      yawGoal = Math.max(0.2, Math.min(1.05, yawGoal + (e.clientX - dragX) * 0.003));
      turned = true;
      dragX = e.clientX;
    }
    hover = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  canvas.addEventListener("pointerleave", () => {
    hover = null;
    tip.classList.remove("on");
  });

  function frame(now) {
    const w = canvas.clientWidth, h = canvas.clientHeight, dpr = devicePixelRatio || 1;
    if (!w || !h) { raf = requestAnimationFrame(frame); return; }
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Camera above the floor; the ribbon turns by `yaw` around its middle.
    // On narrow screens it points further into depth so it fits the width.
    const narrow = w < 640;
    if (!turned) yawGoal = narrow ? 0.85 : 0.45;
    yaw += (yawGoal - yaw) * 0.12;
    const f = narrow ? w * 0.95 : Math.min(700, w * 0.7), len = 1000, half = 90, camH = h * 0.62;
    const cx = w * (narrow ? 0.36 : 0.42), cy = h * (narrow ? 0.18 : 0.12);
    const P = (age, side, up = 0) => {
      const along = (0.5 - age / WINDOW) * len; // +len/2 = now, -len/2 = oldest
      const X = along * Math.cos(yaw) + side * Math.sin(yaw);
      const Z = 900 - along * Math.sin(yaw) + side * Math.cos(yaw);
      const k = f / Math.max(Z, 60);
      return [cx + X * k, cy + (camH - up) * k, k];
    };

    // band
    ctx.beginPath();
    for (let a = 0; a <= WINDOW; a += 5) { const [x, y] = P(a, -half); a ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    for (let a = WINDOW; a >= 0; a -= 5) { const [x, y] = P(a, half); ctx.lineTo(x, y); }
    ctx.closePath();
    ctx.fillStyle = colors.band; ctx.fill();
    ctx.strokeStyle = colors.edge; ctx.lineWidth = 1; ctx.stroke();

    // a grid line and label every minute, labels on the near edge
    ctx.font = "12px 'IBM Plex Mono', monospace"; ctx.textAlign = "center";
    for (let a = 0; a <= WINDOW; a += GRID) {
      const [x1, y1] = P(a, half), [x2, y2, k] = P(a, -half);
      ctx.strokeStyle = colors.grid; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (narrow && a % 120 && a) continue; // fewer labels on phones
      ctx.fillStyle = colors.muted;
      ctx.fillText(a === 0 ? "now" : `${a / 60} min ago`, x2, y2 + 16 * Math.min(1, k * 1.2));
    }

    // events: a stem that grows out of the ribbon on arrival
    let hit = null;
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i], age = (now - e.t) / 1000;
      if (age > WINDOW) { events.splice(i, 1); continue; }
      const grow = reduce.matches ? 1 : 1 - Math.pow(1 - Math.min(1, age / 0.5), 3);
      const big = e.name.startsWith("profile");
      const height = (big ? 92 : 46) * grow;
      const [bx, by, k] = P(age, 0), [tx, ty] = P(age, 0, height);
      ctx.globalAlpha = 1 - Math.max(0, (age - WINDOW * 0.7) / (WINDOW * 0.3)); // fade near the end
      ctx.strokeStyle = big ? colors.accent : colors.text;
      ctx.lineWidth = big ? 3 * Math.min(1.4, k) : 1.5;
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.beginPath(); ctx.arc(tx, ty, big ? 3.5 : 2.5, 0, Math.PI * 2); ctx.fill();

      const text = label(e.name, e.data);
      ctx.font = `${big ? 500 : 400} 13px 'IBM Plex Sans', sans-serif`;
      const flip = tx + 8 + ctx.measureText(text).width > w - 16; // keep labels inside the card
      const lx = flip ? tx - 8 : tx + 8;
      ctx.textAlign = flip ? "right" : "left";
      ctx.fillStyle = colors.text; ctx.fillText(text, lx, ty + 4);
      ctx.font = "12px 'IBM Plex Mono', monospace"; ctx.fillStyle = colors.muted;
      ctx.fillText(e.clock, lx, ty + 20);
      ctx.globalAlpha = 1;
      if (hover && Math.hypot(hover.x - tx, hover.y - ty) < 14) hit = { e, x: tx, y: ty, text };
    }

    if (hit) {
      tip.replaceChildren(hit.text, Object.assign(document.createElement("code"), { textContent: JSON.stringify(hit.e.data) }));
      tip.style.left = `${hit.x}px`;
      tip.style.top = `${hit.y}px`;
      tip.classList.add("on");
    } else tip.classList.remove("on");

    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);

  return {
    push(name, data) {
      events.push({ t: performance.now(), name, data, clock: new Date().toLocaleTimeString([], { hour12: false }) });
    },
    clear() { events.length = 0; },
    refreshColors() { colors = readColors(); },
    stop() { cancelAnimationFrame(raf); },
  };
}
