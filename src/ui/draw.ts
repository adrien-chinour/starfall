/** Shared 2D drawing helpers for the HUD, in the board's visual language. */
export const COL = {
  cy: "#4fc3f7",
  foe: "#e5483b",
  ink: "#d5dfea",
  gold: "#e9b65a",
  mute: "#8a9bb0",
  edge: "#26364b",
  ok: "#5fd38d",
};

export const FONT = 'Rajdhani, "Segoe UI", system-ui, sans-serif';
export const TAU = Math.PI * 2;

export const font = (c: CanvasRenderingContext2D, size: number, weight = 700) => {
  c.font = `${weight} ${size}px ${FONT}`;
};

export function frame(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, accent = COL.cy): void {
  c.fillStyle = "rgba(6,11,19,.74)";
  c.fillRect(x, y, w, h);
  c.strokeStyle = "rgba(79,195,247,.28)";
  c.lineWidth = 1;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  c.strokeStyle = accent;
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x, y + 10);
  c.lineTo(x, y);
  c.lineTo(x + 10, y);
  c.moveTo(x + w - 10, y + h);
  c.lineTo(x + w, y + h);
  c.lineTo(x + w, y + h - 10);
  c.stroke();
}

export function fitText(
  c: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  mw: number,
  size: number,
  weight = 600,
): void {
  let f = size;
  font(c, f, weight);
  while (c.measureText(t).width > mw && f > 9) {
    f--;
    font(c, f, weight);
  }
  c.fillText(t, x, y);
}

export function bar(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  v: number,
  m: number,
  c1: string,
  c2: string,
  label: string,
): void {
  c.fillStyle = "#0a111b";
  c.fillRect(x, y, w, 8);
  const g = c.createLinearGradient(x, 0, x + w, 0);
  g.addColorStop(0, c1);
  g.addColorStop(1, c2);
  c.fillStyle = g;
  c.fillRect(x, y, w * Math.max(0, Math.min(1, v / m)), 8);
  c.strokeStyle = COL.edge;
  c.lineWidth = 1;
  c.strokeRect(x + 0.5, y + 0.5, w - 1, 7);
  c.fillStyle = COL.ink;
  font(c, 13);
  c.textAlign = "left";
  c.fillText(`${label} ${Math.ceil(v)} / ${Math.round(m)}`, x, y - 4);
}

function star(c: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  c.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 5;
    const rr = k % 2 ? r * 0.42 : r;
    c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  c.closePath();
  c.fill();
}

/** Grade insignia: silver chevrons, then gold bars, then stars on a flag plate, laurels for Amiral. */
export function insignia(c: CanvasRenderingContext2D, i: number, x: number, y: number, s: number): void {
  const w = s * 0.78;
  const h = s;
  const flag = i >= 7;
  const gold = i >= 3;
  const met = gold ? ["#fff4d0", "#e9b65a", "#8a5a1c"] : ["#ffffff", "#b9c4d0", "#5d6876"];
  c.save();
  c.translate(x, y);
  c.beginPath();
  c.moveTo(-w / 2, -h / 2);
  c.lineTo(w / 2, -h / 2);
  c.lineTo(w / 2, h * 0.26);
  c.lineTo(0, h / 2);
  c.lineTo(-w / 2, h * 0.26);
  c.closePath();
  const bg = c.createLinearGradient(0, -h / 2, 0, h / 2);
  bg.addColorStop(0, flag ? "#2a1f2c" : "#17283c");
  bg.addColorStop(1, "#060a10");
  c.fillStyle = bg;
  c.fill();
  c.lineJoin = "round";
  c.lineWidth = Math.max(1, s * 0.045);
  c.strokeStyle = gold ? "#e9b65a" : "#8fa0b3";
  c.stroke();
  const mg = c.createLinearGradient(0, -h * 0.3, 0, h * 0.3);
  mg.addColorStop(0, met[0]);
  mg.addColorStop(0.5, met[1]);
  mg.addColorStop(1, met[2]);
  c.fillStyle = mg;
  if (i < 3) {
    const n = i + 1;
    const cw = w * 0.64;
    const ch = h * 0.11;
    const gap = h * 0.17;
    const y0 = -((n - 1) * gap) / 2 - h * 0.04;
    for (let k = 0; k < n; k++) {
      const yy = y0 + k * gap;
      c.beginPath();
      c.moveTo(0, yy - ch);
      c.lineTo(cw / 2, yy + ch * 0.55);
      c.lineTo(cw / 2, yy + ch * 1.4);
      c.lineTo(0, yy - ch * 0.1);
      c.lineTo(-cw / 2, yy + ch * 1.4);
      c.lineTo(-cw / 2, yy + ch * 0.55);
      c.closePath();
      c.fill();
    }
  } else if (i < 7) {
    const n = i - 1;
    const bh = h * 0.065;
    const gap = h * 0.11;
    const y0 = -((n - 1) * gap) / 2 - h * 0.05;
    for (let k = 0; k < n; k++) c.fillRect(-w * 0.32, y0 + k * gap - bh / 2, w * 0.64, bh);
  } else {
    const n = i - 6;
    const r = s * (n === 3 ? 0.1 : 0.12);
    const gap = r * 2.3;
    const x0 = -((n - 1) * gap) / 2;
    for (let k = 0; k < n; k++) star(c, x0 + k * gap, -h * 0.1, r);
  }
  c.restore();
}

export function tacticIcon(c: CanvasRenderingContext2D, id: string, x: number, y: number): void {
  c.save();
  c.translate(x, y);
  c.strokeStyle = COL.cy;
  c.fillStyle = COL.cy;
  c.lineWidth = 2;
  c.lineCap = "round";
  c.beginPath();
  if (id === "orbit") {
    c.arc(0, 0, 8, 0.5, TAU - 0.3);
    c.stroke();
    c.beginPath();
    c.moveTo(8.5, -6);
    c.lineTo(9, 0);
    c.lineTo(3.5, -3);
    c.closePath();
    c.fill();
    c.beginPath();
    c.arc(0, 0, 2.2, 0, TAU);
    c.fill();
  } else if (id === "approach") {
    c.moveTo(-9, 0);
    c.lineTo(5, 0);
    c.moveTo(0, -5);
    c.lineTo(5, 0);
    c.lineTo(0, 5);
    c.stroke();
    c.beginPath();
    c.arc(9, 0, 2.2, 0, TAU);
    c.fill();
  } else {
    c.moveTo(-9, 0);
    c.lineTo(9, 0);
    c.moveTo(-5, -4);
    c.lineTo(-9, 0);
    c.lineTo(-5, 4);
    c.moveTo(5, -4);
    c.lineTo(9, 0);
    c.lineTo(5, 4);
    c.stroke();
  }
  c.restore();
}

export const fmtDist = (d: number): string =>
  d >= 1000 ? `${(d / 1000).toFixed(1).replace(".", ",")} k u` : `${Math.round(d)} u`;
