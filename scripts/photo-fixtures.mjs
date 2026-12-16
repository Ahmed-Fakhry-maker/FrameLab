// Test photos with a known right answer, for background and object removal. Each one
// is a drawn subject over a drawn background, so the true edges are known exactly.
import { createCanvas, loadImage } from "@napi-rs/canvas";

const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const layer = (width, height, draw) => {
  const canvas = createCanvas(width, height), context = canvas.getContext("2d");
  draw(context, width, height);
  return canvas;
};
const speckle = (canvas, amount, seed) => {
  const context = canvas.getContext("2d"), image = context.getImageData(0, 0, canvas.width, canvas.height), next = random(seed);
  for (let i = 0; i < image.data.length; i += 4) {
    const shift = (next() - 0.5) * amount;
    for (let c = 0; c < 3; c++) image.data[i + c] += shift;
  }
  context.putImageData(image, 0, 0);
  return canvas;
};

const backgrounds = {
  studio: (c, w, h) => {
    const fill = c.createLinearGradient(0, 0, w, h);
    fill.addColorStop(0, "#c9d6dc"); fill.addColorStop(1, "#8fa3ad");
    c.fillStyle = fill; c.fillRect(0, 0, w, h);
  },
  leaves: (c, w, h) => {
    const next = random(7);
    c.fillStyle = "#3d5b34"; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 1500; i++) {
      c.save();
      c.translate(next() * w, next() * h); c.rotate(next() * 6.3);
      c.fillStyle = `hsl(${85 + next() * 45} ${25 + next() * 30}% ${18 + next() * 34}%)`;
      c.beginPath(); c.ellipse(0, 0, 8 + next() * 20, 3 + next() * 7, 0, 0, 6.3); c.fill();
      c.restore();
    }
  },
  bricks: (c, w, h) => {
    const next = random(3);
    c.fillStyle = "#b9aea0"; c.fillRect(0, 0, w, h);
    for (let y = 0, row = 0; y < h; y += 34, row++) for (let x = row % 2 ? -42 : 0; x < w; x += 84) {
      c.fillStyle = `hsl(${12 + next() * 10} ${35 + next() * 15}% ${38 + next() * 14}%)`;
      c.fillRect(x + 2, y + 2, 80, 30);
    }
  },
};
const person = (c, w, h, hair) => {
  c.fillStyle = "#8c2f39";
  c.beginPath(); c.ellipse(w / 2, h * 1.02, w * 0.33, h * 0.3, 0, 0, 6.3); c.fill();
  c.fillStyle = "#d9a98a"; c.fillRect(w * 0.44, h * 0.55, w * 0.12, h * 0.22);
  if (hair) {
    const next = random(11);
    c.strokeStyle = "#2b1c14"; c.fillStyle = "#2b1c14";
    c.beginPath(); c.ellipse(w / 2, h * 0.38, w * 0.19, h * 0.21, 0, 0, 6.3); c.fill();
    for (let i = 0; i < 900; i++) {
      const turn = Math.PI * (0.85 + next() * 1.3), x = w / 2 + Math.cos(turn) * w * 0.17, y = h * 0.38 + Math.sin(turn) * h * 0.19;
      const long = 14 + next() * 42, bend = turn + (next() - 0.5) * 1.4;
      c.lineWidth = 0.6 + next() * 1.3;
      c.beginPath(); c.moveTo(x, y);
      c.quadraticCurveTo(x + Math.cos(turn) * long * 0.6, y + Math.sin(turn) * long * 0.6, x + Math.cos(bend) * long, y + Math.sin(bend) * long);
      c.stroke();
    }
  }
  c.fillStyle = "#e3b596";
  c.beginPath(); c.ellipse(w / 2, h * 0.43, w * 0.13, h * 0.18, 0, 0, 6.3); c.fill();
};

/** `least` is how closely each automatic result must match, and what the reviewer saw. */
export const cutouts = [
  { name: "hair", background: "studio", subject: (c, w, h) => person(c, w, h, true) },
  { name: "busy", background: "leaves", subject: (c, w, h) => person(c, w, h, false) },
  { name: "soft", background: "bricks", subject: (c, w, h) => {
    c.filter = "blur(7px)"; c.fillStyle = "#f3d24b";
    c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.25, h * 0.3, 0, 0, 6.3); c.fill(); c.filter = "none";
  } },
  { name: "veil", background: "studio", subject: (c, w, h) => {
    c.fillStyle = "rgba(250, 246, 235, 0.55)";
    c.beginPath(); c.moveTo(w * 0.5, h * 0.12); c.lineTo(w * 0.86, h); c.lineTo(w * 0.14, h); c.fill();
    c.fillStyle = "#42506b";
    c.beginPath(); c.ellipse(w / 2, h * 0.62, w * 0.17, h * 0.4, 0, 0, 6.3); c.fill();
  } },
].map(({ name, background, subject }) => ({ name, make(width = 800, height = 1000) {
  const cut = layer(width, height, subject);
  const photo = layer(width, height, (c) => { backgrounds[background](c, width, height); c.drawImage(cut, 0, 0); });
  speckle(photo, 10, 5);
  const truth = cut.getContext("2d").getImageData(0, 0, width, height).data;
  const { data } = photo.getContext("2d").getImageData(0, 0, width, height);
  return { canvas: photo, pixels: { data, width, height }, alpha: Uint8ClampedArray.from({ length: width * height }, (_, i) => truth[i * 4 + 3]) };
} }));

/** How far a cutout is from the truth: overlap of the solid parts, and the average error near the edge. */
export function judge(found, truth, width) {
  let both = 0, either = 0, off = 0, near = 0;
  for (let i = 0; i < truth.length; i++) {
    const a = found[i] > 127, b = truth[i] > 127;
    if (a && b) both++;
    if (a || b) either++;
    const x = i % width;
    let edge = truth[i] > 2 && truth[i] < 253;
    for (const j of [x > 5 ? i - 6 : i, x < width - 6 ? i + 6 : i, i - width * 6, i + width * 6])
      if (truth[j] !== undefined && (truth[j] > 127) !== b) edge = true;
    if (edge) { near++; off += Math.abs(found[i] - truth[i]) / 255; }
  }
  return { overlap: both / either, edge: off / near };
}

/** Backgrounds with an unwanted object on top, the area to erase, and the picture without it. */
export const erasures = Object.keys(backgrounds).map((name) => ({ name, make(width = 600, height = 450) {
  const clean = speckle(layer(width, height, backgrounds[name]), 8, 9);
  const photo = layer(width, height, (c) => {
    c.drawImage(clean, 0, 0);
    c.fillStyle = "#1f3fd0"; c.beginPath(); c.arc(width * 0.45, height * 0.5, 45, 0, 6.3); c.fill();
    c.fillStyle = "#ffffff"; c.fillRect(width * 0.45 - 12, height * 0.5 - 12, 24, 24);
  });
  const hole = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (Math.hypot(x - width * 0.45, y - height * 0.5) < 52) hole[y * width + x] = 1;
  const pixels = (canvas) => ({ data: canvas.getContext("2d").getImageData(0, 0, width, height).data, width, height });
  return { canvas: photo, pixels: pixels(photo), clean: pixels(clean), hole };
} }));

export async function openPhoto(file, side) {
  const image = await loadImage(file), scale = Math.min(1, side / Math.max(image.width, image.height));
  const width = Math.round(image.width * scale), height = Math.round(image.height * scale);
  const canvas = layer(width, height, (c) => c.drawImage(image, 0, 0, width, height));
  return { canvas, pixels: { data: canvas.getContext("2d").getImageData(0, 0, width, height).data, width, height } };
}
