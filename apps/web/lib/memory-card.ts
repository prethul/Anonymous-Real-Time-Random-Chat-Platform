import type { Memory } from "@ochena/shared";
import { brand } from "./copy";

export type Format = "story" | "square";
export function together(seconds: number) {
  if (seconds < 1) return "Less than a second together";
  const h = Math.floor(seconds / 3600),
    m = Math.floor(seconds / 60) % 60,
    s = seconds % 60;
  return (
    [h && h + "h", m && m + "m", s && s + "s"].filter(Boolean).join(" ") +
    " together"
  );
}
export function dateInDhaka(start: number) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(start);
}
// One full-resolution drawing supplies the thumbnail, preview and exported file.
export async function renderMemory(memory: Memory, format: Format) {
  const face = '"Geist Variable", sans-serif';
  await Promise.all([
    document.fonts.load("600 40px " + face),
    document.fonts.load("400 34px " + face),
  ]);
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const w = (canvas.width = 1080),
    h = (canvas.height = format === "story" ? 1920 : 1080);
  const tall = h > 1080;
  const context = canvas.getContext("2d");
  if (!context) throw Error("Canvas unavailable");
  const c = context;
  let seed = memory.start % 2147483647;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, "#080f22");
  bg.addColorStop(0.46, "#182042");
  bg.addColorStop(0.87, "#544777");
  bg.addColorStop(1, "#0d1220");
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  glow(40, h * 0.43, 740, "#7955d64a");
  glow(w, h * 0.23, 600, "#3275d33d");
  glow(530, h * 0.88, 560, "#ffbdab80");
  function star(x: number, y: number, r: number) {
    c.beginPath();
    c.moveTo(x, y - r);
    c.quadraticCurveTo(x, y, x + r * 0.76, y);
    c.quadraticCurveTo(x, y, x, y + r);
    c.quadraticCurveTo(x, y, x - r * 0.76, y);
    c.quadraticCurveTo(x, y, x, y - r);
    c.fill();
  }
  for (let i = 0; i < h / 3; i++) {
    const x = random() * w,
      y = random() * h * 0.9;
    c.fillStyle = "rgba(229,233,255," + (random() * 0.7 + 0.15) + ")";
    if (x > 130 && x < w - 130 && y > h * 0.2) c.globalAlpha = 0.24;
    if (i % 32 === 0) star(x, y, 5 + random() * 7);
    else {
      c.beginPath();
      c.arc(x, y, random() * 1.7 + 0.4, 0, Math.PI * 2);
      c.fill();
    }
    c.globalAlpha = 1;
  }
  const moonY = tall ? 282 : 138;
  glow(540, moonY, 210, "#ffdb9b38");
  c.save();
  c.translate(540, moonY);
  c.rotate(-0.52);
  c.scale(tall ? 1.27 : 0.85, tall ? 1.27 : 0.85);
  c.fillStyle = "#fff0ce";
  c.beginPath();
  c.arc(0, 0, 62, -Math.PI / 2, Math.PI / 2, true);
  c.bezierCurveTo(-52, 36, -52, -36, 0, -62);
  c.fill();
  star(31, -21, 13);
  star(57, 15, 7);
  c.restore();
  const horizon = h - (tall ? 225 : 120);
  for (let i = 0; i < 4; i++) {
    c.fillStyle = ["#423e69", "#282e51", "#171f39", "#10172a"][i];
    c.beginPath();
    c.moveTo(0, horizon);
    let n = 0;
    for (let x = 0; x <= w; x += 4) {
      n = n * 0.89 + (random() - 0.5) * 6;
      const d = Math.abs(x - 540) / 540;
      const rise =
        (tall ? 265 : 126) *
        (1 - i * 0.19) *
        d *
        (0.87 +
          0.14 * Math.sin(x * 0.019 + 2 * i) +
          0.12 * Math.cos(x * 0.032 + i));
      c.lineTo(x, horizon - rise + n - 21 + i * 6);
    }
    c.lineTo(w, horizon);
    c.fill();
  }
  const lake = c.createLinearGradient(0, horizon, 0, h);
  lake.addColorStop(0, "#343254");
  lake.addColorStop(0.8, "#0a1020");
  c.fillStyle = lake;
  c.fillRect(0, horizon, w, h - horizon);
  for (let i = 0; i < 300; i++) {
    const t = random();
    c.fillStyle = "rgba(255,221,200," + (1 - t) * 0.32 + ")";
    c.fillRect(
      540 + (random() - 0.5) * (75 + 450 * t),
      horizon + t * (h - horizon),
      random() * 36,
      1 + random() * 2,
    );
  }
  const grain = c.getImageData(0, 0, w, h);
  for (let i = 0; i < grain.data.length; i += 4) {
    const n = (random() - 0.5) * 8;
    for (let k = 0; k < 3; k++) grain.data[i + k] += n;
  }
  c.putImageData(grain, 0, 0);
  const edge = c.createLinearGradient(0, 0, w, h);
  edge.addColorStop(0, "#ffedcfaa");
  edge.addColorStop(0.5, "#c3bcff36");
  edge.addColorStop(1, "#90caff99");
  c.strokeStyle = edge;
  c.lineWidth = 2;
  c.beginPath();
  c.roundRect(28, 28, w - 56, h - 56, 42);
  c.stroke();
  c.textAlign = "center";
  c.textBaseline = "middle";
  function text(
    value: string,
    y: number,
    size: number,
    x = 540,
    color = "#fff9f0",
    style = "500",
    font = face,
    max = 900,
  ) {
    c.font = style + " " + size + "px " + font;
    c.fillStyle = color;
    c.fillText(value, x, y, max);
  }
  const serif = 'Georgia, "Times New Roman", serif';
  text(
    "Two strangers,",
    tall ? 495 : 274,
    tall ? 102 : 82,
    540,
    "#fff9f0",
    "normal",
    serif,
  );
  text(
    "one conversation.",
    tall ? 613 : 366,
    tall ? 102 : 82,
    540,
    "#ffe8ca",
    "italic",
    serif,
  );
  const box = tall ? 778 : 457,
    bh = tall ? 322 : 218;
  c.beginPath();
  c.roundRect(109, box, 862, bh, 38);
  c.fillStyle = "#0c143e66";
  c.fill();
  c.stroke();
  text(together(memory.seconds), box + bh * 0.24, tall ? 47 : 39);
  for (const [x, count, label] of [
    [330, memory.delivered, "Messages"],
    [750, memory.reactions, "Reactions"],
  ] as const) {
    text(
      String(count),
      box + bh * 0.57,
      tall ? 70 : 52,
      x,
      "white",
      "600",
      face,
      355,
    );
    text(
      count === 1 ? label.slice(0, -1) : label,
      box + bh * 0.82,
      tall ? 35 : 29,
      x,
      "#dfd9fa",
    );
  }
  c.fillStyle = "#eee9ff50";
  c.fillRect(539, box + bh * 0.45, 2, bh * 0.4);
  text(
    dateInDhaka(memory.start),
    tall ? 1190 : 733,
    tall ? 36 : 30,
    540,
    "#eee7ff",
  );
  const quoteSize = tall ? 52 : 41;
  c.font = "italic " + quoteSize + "px " + serif;
  const lines = [""];
  for (const word of ("“" + memory.quote + "”").split(" ")) {
    const line = lines.length - 1,
      next = (lines[line] + " " + word).trim();
    if (c.measureText(next).width > 830) lines.push(word);
    else lines[line] = next;
  }
  lines.forEach((line, i) =>
    text(
      line,
      (tall ? 1390 : 834) + (i - (lines.length - 1) / 2) * quoteSize * 1.24,
      quoteSize,
      540,
      "#fff9ee",
      "italic",
      serif,
    ),
  );
  text(
    brand.name,
    h - (tall ? 100 : 65),
    tall ? 42 : 32,
    540,
    "#fff8ed",
    "600",
  );
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (file) => (file ? resolve(file) : reject(Error("PNG unavailable"))),
      "image/png",
    ),
  );
}
