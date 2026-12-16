// Draws every photo fixture before and after editing on one sheet, for review by eye.
// Usage: node scripts/review-photos.mjs [output.png]
import fs from "node:fs";
import path from "node:path";
import { createCanvas } from "@napi-rs/canvas";
import { edgeColors, findSubject } from "../src/cutout.ts";
import { fillHole } from "../src/erase.ts";
import { cutouts, erasures, judge, openPhoto } from "./photo-fixtures.mjs";

const file = path.resolve(process.argv[2] || ".taste-skill/shots/photo-review.png");
const pairs = [];
const toCanvas = ({ data, width, height }) => {
  const canvas = createCanvas(width, height), context = canvas.getContext("2d"), image = context.createImageData(width, height);
  image.data.set(data);
  context.putImageData(image, 0, 0);
  return canvas;
};
const photos = ["public/images/garden.jpg", "public/images/botanical.jpg", "public/templates/media/portrait-amber.jpg", "public/templates/media/still-life.jpg"];
for (const item of [...cutouts.map((fixture) => ({ name: fixture.name, ...fixture.make() })),
  ...await Promise.all(photos.map(async (photo) => ({ name: path.basename(photo), ...await openPhoto(photo, 1280) })))]) {
  const { data, width, height } = item.pixels, alpha = findSubject(item.pixels), edge = edgeColors(item.pixels, alpha);
  const out = new Uint8ClampedArray(data.length);
  for (let i = 0; i < alpha.length; i++) {
    const tint = edge[i * 4 + 3] / 255;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = data[i * 4 + c] * (1 - tint) + edge[i * 4 + c] * tint;
    out[i * 4 + 3] = alpha[i];
  }
  console.log(`cutout ${item.name}`, item.alpha ? judge(alpha, item.alpha, width) : "");
  pairs.push([item.canvas, toCanvas({ data: out, width, height })]);
}
for (const fixture of erasures) {
  const { canvas, pixels, hole } = fixture.make();
  pairs.push([canvas, toCanvas({ ...pixels, data: fillHole(pixels, hole) })]);
}
const side = 300, sheet = createCanvas(side * pairs.length, side * 2.6), context = sheet.getContext("2d");
context.fillStyle = "#e040d0";
context.fillRect(0, 0, sheet.width, sheet.height);
pairs.forEach((pair, column) => pair.forEach((picture, row) => {
  const scale = Math.min(side / picture.width, side * 1.3 / picture.height);
  context.drawImage(picture, column * side, row * side * 1.3, picture.width * scale, picture.height * scale);
}));
fs.mkdirSync(path.dirname(file), { recursive: true });
fs.writeFileSync(file, sheet.toBuffer("image/png"));
console.log(`Saved ${file}`);
