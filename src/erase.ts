// Fills an erased area with matching texture from the rest of the photo, working from a
// tiny copy up to full size. Runs in a worker and in Node checks, without the browser.
import type { Pixels } from "./cutout.ts";

type Level = { color: Float32Array; hole: Uint8Array; width: number; height: number };
const HALF = 3;
const BLOCKED = 1e12;

function repeatable() {
  let state = 0x2545f491;
  // The same selection always gives the same result.
  return () => {
    state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}
function halve({ color, hole, width, height }: Level): Level {
  const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1);
  const out = { color: new Float32Array(w * h * 3), hole: new Uint8Array(w * h), width: w, height: h };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let known = 0, total = 0;
    const to = (y * w + x) * 3;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const from = Math.min(height - 1, y * 2 + dy) * width + Math.min(width - 1, x * 2 + dx);
      total++;
      if (hole[from]) continue;
      known++;
      for (let c = 0; c < 3; c++) out.color[to + c] += color[from * 3 + c];
    }
    if (known < total) out.hole[y * w + x] = 1;
    for (let c = 0; c < 3; c++) out.color[to + c] /= known || 1;
  }
  return out;
}
/** Places a whole patch can be copied from: fully inside the picture and free of holes. */
function sources({ hole, width, height }: Level) {
  const sums = new Int32Array((width + 1) * (height + 1)), w = width + 1;
  for (let y = 0; y < height; y++) for (let x = 0, row = 0; x < width; x++) {
    row += hole[y * width + x];
    sums[(y + 1) * w + x + 1] = sums[y * w + x + 1] + row;
  }
  const usable = new Uint8Array(width * height), list: number[] = [];
  for (let y = HALF; y < height - HALF; y++) for (let x = HALF; x < width - HALF; x++) {
    const a = y - HALF, b = y + HALF + 1, c = x - HALF, d = x + HALF + 1;
    if (sums[b * w + d] - sums[a * w + d] - sums[b * w + c] + sums[a * w + c]) continue;
    usable[y * width + x] = 1;
    list.push(y * width + x);
  }
  return { usable, list };
}

/**
 * Fill the pixels marked in `hole`. Returns a copy of the picture's colors, or null when
 * too little of the picture is left to copy from. `progress` runs from 0 to 1.
 */
export function fillHole({ data, width, height }: Pixels, hole: Uint8Array, progress: (done: number) => void = () => {}): Uint8ClampedArray | null {
  const full: Level = { color: new Float32Array(width * height * 3), hole: new Uint8Array(width * height), width, height };
  for (let i = 0; i < width * height; i++) {
    // See-through pixels are nothing to copy, but they only need filling where marked.
    full.hole[i] = hole[i] || data[i * 4 + 3] < 250 ? 1 : 0;
    for (let c = 0; c < 3; c++) full.color[i * 3 + c] = data[i * 4 + c];
  }
  const levels = [full];
  const reach = (level: Level) => {
    // The widest run of missing pixels says how far texture has to travel.
    let most = 0;
    for (let y = 0; y < level.height; y++) for (let x = 0, run = 0; x < level.width; x++) {
      run = level.hole[y * level.width + x] ? run + 1 : 0;
      most = Math.max(most, run);
    }
    return most;
  };
  while (levels.length < 9) {
    const last = levels.at(-1)!;
    if (Math.min(last.width, last.height) < 32 || reach(last) <= HALF * 4) break;
    const next = halve(last);
    if (sources(next).list.length < 60) break;
    levels.push(next);
  }
  if (!sources(levels.at(-1)!).list.length) return null;

  const random = repeatable();
  let guide: Int32Array | null = null, done = 0;
  const work = levels.reduce((sum, level) => sum + level.width * level.height, 0);
  for (let depth = levels.length - 1; depth >= 0; depth--) {
    const level = levels[depth], { color, width: w, height: h } = level, n = w * h;
    const { usable, list } = sources(level);
    if (!list.length) return null;
    const missing: number[] = [], targets: number[] = [], isTarget = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (level.hole[i]) missing.push(i);
    for (const i of missing) {
      const x = i % w, y = (i / w) | 0;
      for (let ty = Math.max(0, y - HALF); ty <= Math.min(h - 1, y + HALF); ty++)
        for (let tx = Math.max(0, x - HALF); tx <= Math.min(w - 1, x + HALF); tx++) isTarget[ty * w + tx] = 1;
    }
    for (let i = 0; i < n; i++) if (isTarget[i]) targets.push(i);
    // Patches near the known rim are more reliable, so they count for more.
    const trust = new Float32Array(n).fill(1);
    let ring = missing.slice(), ringLeft = new Uint8Array(level.hole);
    for (let step = 1; ring.length; step++) {
      const inner: number[] = [], rim: number[] = [];
      for (const i of ring) {
        const x = i % w, y = (i / w) | 0;
        ((x && !ringLeft[i - 1]) || (x < w - 1 && !ringLeft[i + 1]) || (y && !ringLeft[i - w]) || (y < h - 1 && !ringLeft[i + w]) ? rim : inner).push(i);
      }
      if (!rim.length) { for (const i of inner) trust[i] = 0.05; break; }
      for (const i of rim) { trust[i] = Math.max(0.05, 1.25 ** -step); ringLeft[i] = 0; }
      ring = inner;
    }

    const match = new Int32Array(n).fill(-1), price = new Float32Array(n).fill(BLOCKED);
    const measure = (target: number, source: number, limit: number) => {
      const tx = target % w, ty = (target / w) | 0;
      const x0 = Math.max(-HALF, -tx), x1 = Math.min(HALF, w - 1 - tx), y0 = Math.max(-HALF, -ty), y1 = Math.min(HALF, h - 1 - ty);
      const scale = 49 / ((x1 - x0 + 1) * (y1 - y0 + 1));
      let sum = 0;
      for (let dy = y0; dy <= y1; dy++) {
        for (let dx = x0, a = (target + dy * w + x0) * 3, b = (source + dy * w + x0) * 3; dx <= x1; dx++, a += 3, b += 3) {
          const r = color[a] - color[b], g = color[a + 1] - color[b + 1], u = color[a + 2] - color[b + 2];
          sum += r * r + g * g + u * u;
        }
        if (sum * scale >= limit) return BLOCKED;
      }
      return sum * scale;
    };
    const seed = (i: number) => {
      if (guide) {
        const parent = levels[depth + 1], px = Math.min(parent.width - 1, (i % w) >> 1), py = Math.min(parent.height - 1, ((i / w) | 0) >> 1);
        const from = guide[py * parent.width + px];
        if (from >= 0) {
          const x = (from % parent.width) * 2 + ((i % w) & 1), y = ((from / parent.width) | 0) * 2 + (((i / w) | 0) & 1);
          const at = y * w + x;
          if (x < w && y < h && usable[at]) return at;
        }
      }
      return list[(random() * list.length) | 0];
    };
    for (const i of targets) match[i] = seed(i);
    /** Rebuild the missing pixels from every patch that covers them. */
    const paint = (sharp: boolean) => {
      const spread = Float32Array.from(targets, (i) => price[i]).sort();
      const usual = Math.max(60, spread[Math.floor(spread.length * 0.6)] || 0) * (sharp ? 0.35 : 1);
      const fresh = new Float32Array(missing.length * 3);
      missing.forEach((i, k) => {
        const x = i % w, y = (i / w) | 0;
        let r = 0, g = 0, b = 0, total = 0;
        for (let dy = -HALF; dy <= HALF; dy++) for (let dx = -HALF; dx <= HALF; dx++) {
          const tx = x + dx, ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= w || ty >= h) continue;
          const t = ty * w + tx, from = (match[t] - dy * w - dx) * 3;
          const weight = trust[t] * Math.exp(-Math.min(price[t] / (2 * usual), 40)) * (sharp ? 1 / (1 + dx * dx + dy * dy) : 1) + 1e-9;
          r += color[from] * weight; g += color[from + 1] * weight; b += color[from + 2] * weight; total += weight;
        }
        fresh[k * 3] = r / total; fresh[k * 3 + 1] = g / total; fresh[k * 3 + 2] = b / total;
      });
      missing.forEach((i, k) => { for (let c = 0; c < 3; c++) color[i * 3 + c] = fresh[k * 3 + c]; });
    };
    if (guide) paint(false);
    else {
      // Nothing is known yet, so start by spreading the surrounding colors inward.
      const open = new Uint8Array(level.hole);
      for (let left = missing.slice(); left.length;) {
        const next: number[] = [], ready: number[] = [];
        for (const i of left) {
          const x = i % w;
          let count = 0;
          const sum = [0, 0, 0];
          for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && !open[j]) {
            count++;
            for (let c = 0; c < 3; c++) sum[c] += color[j * 3 + c];
          }
          if (!count) { next.push(i); continue; }
          for (let c = 0; c < 3; c++) color[i * 3 + c] = sum[c] / count;
          ready.push(i);
        }
        if (!ready.length) break;
        for (const i of ready) open[i] = 0;
        left = next;
      }
    }
    // Large areas settle on the smaller copies. The full size then only needs a light touch.
    const rounds = depth === levels.length - 1 ? 12 : targets.length > 400_000 ? 1 : targets.length > 120_000 ? 2 : Math.min(8, 2 + depth * 2);
    for (let round = 0; round < rounds; round++) {
      for (const i of targets) price[i] = measure(i, match[i], BLOCKED);
      for (let pass = 0; pass < 2; pass++) {
        const way = pass ? -1 : 1;
        for (let k = pass ? targets.length - 1 : 0; k >= 0 && k < targets.length; k += way) {
          const i = targets[k], x = i % w;
          const attempt = (source: number) => {
            if (source < 0 || source >= n || !usable[source] || source === match[i]) return;
            const cost = measure(i, source, price[i]);
            if (cost < price[i]) { price[i] = cost; match[i] = source; }
          };
          if (x - way >= 0 && x - way < w && isTarget[i - way]) attempt(match[i - way] + way);
          if (i - way * w >= 0 && i - way * w < n && isTarget[i - way * w]) attempt(match[i - way * w] + way * w);
          // Nearly identical already, as on a plain wall.
          if (price[i] < 300) continue;
          const least = depth && targets.length < 120_000 ? 1 : 8;
          for (let span = Math.max(w, h); span >= least; span = Math.floor(span / (least === 1 ? 2 : 3))) {
            const sx = (match[i] % w) + Math.round((random() * 2 - 1) * span), sy = ((match[i] / w) | 0) + Math.round((random() * 2 - 1) * span);
            if (sx >= 0 && sy >= 0 && sx < w && sy < h) attempt(sy * w + sx);
          }
        }
      }
      paint(depth === 0 && round === rounds - 1);
      progress((done + (w * h * (round + 1)) / rounds) / work);
    }
    done += w * h;
    guide = match;
  }
  const out = new Uint8ClampedArray(data);
  for (let i = 0; i < width * height; i++) if (hole[i]) {
    for (let c = 0; c < 3; c++) out[i * 4 + c] = full.color[i * 3 + c];
    out[i * 4 + 3] = 255;
  }
  return out;
}

export type Patch = Pixels & { x: number; y: number };
/** Fill the painted area and return only the part that changed, see-through around it. */
export function erase(pixels: Pixels, painted: Uint8Array, progress?: (done: number) => void): Patch | null {
  const { width, height } = pixels;
  const grow = (area: Uint8Array, by: number) => {
    const out = new Uint8Array(area);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (area[y * width + x])
      for (let dy = Math.max(-by, -y); dy <= Math.min(by, height - 1 - y); dy++)
        for (let dx = Math.max(-by, -x); dx <= Math.min(by, width - 1 - x); dx++) out[(y + dy) * width + x + dx] = 1;
    return out;
  };
  // Reach slightly past the paint, because objects have soft outlines.
  const hole = grow(painted, 2), filled = fillHole(pixels, hole, progress);
  if (!filled) return null;
  // A rim of unchanged pixels keeps the seam invisible when the photo is drawn smaller.
  const shown = grow(hole, 2);
  let left = width, top = height, right = -1, bottom = -1;
  for (let i = 0; i < shown.length; i++) if (shown[i]) {
    const x = i % width, y = (i / width) | 0;
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (right < 0) return null;
  const w = right - left + 1, h = bottom - top + 1, data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const from = (y + top) * width + x + left, to = (y * w + x) * 4;
    if (shown[from]) for (let c = 0; c < 4; c++) data[to + c] = filled[from * 4 + c];
  }
  return { data, width: w, height: h, x: left, y: top };
}
