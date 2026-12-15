// Finds the subject of a photo and measures how see-through its edges are. Runs in a
// worker and in Node checks, so nothing here touches the browser.
export type Pixels = { data: Uint8ClampedArray; width: number; height: number };
/** What the person painted over each pixel. */
export const KEEP = 1, REMOVE = 2;

/** Longest side of the copy used to find the outline. Edges are measured on the larger one. */
const OUTLINE_SIDE = 320;
const smooth = (low: number, high: number, value: number) => {
  const t = Math.max(0, Math.min(1, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};

function shrink({ data, width, height }: Pixels, side: number, hints?: Uint8Array) {
  const scale = Math.min(1, side / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
  const color = new Float32Array(w * h * 3), weight = new Float32Array(w * h), painted = new Uint8Array(w * h);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const from = y * width + x, to = Math.min(h - 1, (y * h / height) | 0) * w + Math.min(w - 1, (x * w / width) | 0);
    // A see-through pixel has no color worth learning.
    const solid = data[from * 4 + 3] / 255 + 1e-4;
    for (let c = 0; c < 3; c++) color[to * 3 + c] += data[from * 4 + c] * solid;
    weight[to] += solid;
    if (hints?.[from]) painted[to] = hints[from];
  }
  for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) color[i * 3 + c] /= weight[i] || 1;
  return { color, painted, width: w, height: h };
}

/**
 * How much the color must change on the way from the nearest seed to each pixel. Unlike a
 * plain distance, this stays near zero across a smooth or evenly lit background.
 */
function barrier(color: Float32Array, w: number, h: number, seeds: Uint8Array) {
  const n = w * h, cost = new Float32Array(n).fill(1e9), high = color.slice(), low = color.slice();
  for (let i = 0; i < n; i++) if (seeds[i]) cost[i] = 0;
  const reach = (i: number, j: number) => {
    let total = 0;
    for (let c = 0; c < 3; c++)
      total += Math.max(high[j * 3 + c], color[i * 3 + c]) - Math.min(low[j * 3 + c], color[i * 3 + c]);
    if (total >= cost[i]) return;
    cost[i] = total;
    for (let c = 0; c < 3; c++) {
      high[i * 3 + c] = Math.max(high[j * 3 + c], color[i * 3 + c]);
      low[i * 3 + c] = Math.min(low[j * 3 + c], color[i * 3 + c]);
    }
  };
  for (let pass = 0; pass < 6; pass++) {
    if (pass % 2 === 0)
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) { if (x) reach(i, i - 1); if (y) reach(i, i - w); }
    else
      for (let y = h - 1, i = n - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--, i--) { if (x < w - 1) reach(i, i + 1); if (y < h - 1) reach(i, i + w); }
  }
  return cost;
}

const COMPONENTS = 5;
/** A small set of typical colors, with how far each usually strays. */
class Colors {
  private mean = new Float64Array(COMPONENTS * 3);
  private inverse = new Float64Array(COMPONENTS * 6);
  private base = new Float64Array(COMPONENTS).fill(Infinity);

  learn(color: Float32Array, use: Uint8Array, wanted: number) {
    const members: number[] = [];
    for (let i = 0; i < use.length; i++) if (use[i] === wanted) members.push(i);
    this.base.fill(Infinity);
    if (!members.length) return;
    const own = new Uint8Array(members.length), centers = new Float64Array(COMPONENTS * 3);
    // Start from colors that are far apart, then settle.
    const gap = new Float64Array(members.length).fill(1e9);
    for (let k = 0, next = members.length >> 1; k < COMPONENTS; k++) {
      for (let c = 0; c < 3; c++) centers[k * 3 + c] = color[members[next] * 3 + c];
      let far = -1;
      for (let m = 0; m < members.length; m++) {
        const d = this.gap(color, members[m], centers, k);
        if (d < gap[m]) gap[m] = d;
        if (gap[m] > far) { far = gap[m]; next = m; }
      }
    }
    const step = Math.max(1, Math.floor(members.length / 6000));
    for (let round = 0; round < 6; round++) {
      const sum = new Float64Array(COMPONENTS * 4);
      for (let m = 0; m < members.length; m += round < 5 ? step : 1) {
        let best = 0, least = Infinity;
        for (let k = 0; k < COMPONENTS; k++) {
          const d = this.gap(color, members[m], centers, k);
          if (d < least) { least = d; best = k; }
        }
        own[m] = best;
        for (let c = 0; c < 3; c++) sum[best * 4 + c] += color[members[m] * 3 + c];
        sum[best * 4 + 3]++;
      }
      if (round < 5) for (let k = 0; k < COMPONENTS; k++) if (sum[k * 4 + 3])
        for (let c = 0; c < 3; c++) centers[k * 3 + c] = sum[k * 4 + c] / sum[k * 4 + 3];
    }
    const stats = new Float64Array(COMPONENTS * 10);
    for (let m = 0; m < members.length; m++) {
      const at = own[m] * 10, i = members[m] * 3, r = color[i], g = color[i + 1], b = color[i + 2];
      stats[at]++; stats[at + 1] += r; stats[at + 2] += g; stats[at + 3] += b;
      stats[at + 4] += r * r; stats[at + 5] += r * g; stats[at + 6] += r * b;
      stats[at + 7] += g * g; stats[at + 8] += g * b; stats[at + 9] += b * b;
    }
    for (let k = 0; k < COMPONENTS; k++) {
      const s = stats.subarray(k * 10, k * 10 + 10), count = s[0];
      if (count < 4) continue;
      const r = s[1] / count, g = s[2] / count, b = s[3] / count;
      // The floor keeps a perfectly flat color from rejecting slight noise.
      const floor = 12;
      const rr = s[4] / count - r * r + floor, rg = s[5] / count - r * g, rb = s[6] / count - r * b;
      const gg = s[7] / count - g * g + floor, gb = s[8] / count - g * b, bb = s[9] / count - b * b + floor;
      const a = gg * bb - gb * gb, d = rb * gb - rg * bb, e = rg * gb - rb * gg;
      const size = Math.max(1e-6, rr * a + rg * d + rb * e);
      this.mean.set([r, g, b], k * 3);
      this.inverse.set([a / size, d / size, e / size, (rr * bb - rb * rb) / size, (rg * rb - rr * gb) / size, (rr * gg - rg * rg) / size], k * 6);
      this.base[k] = -Math.log(count / members.length) + 0.5 * Math.log(size);
    }
  }
  private gap(color: Float32Array, i: number, centers: Float64Array, k: number) {
    const r = color[i * 3] - centers[k * 3], g = color[i * 3 + 1] - centers[k * 3 + 1], b = color[i * 3 + 2] - centers[k * 3 + 2];
    return r * r + g * g + b * b;
  }
  /** How poorly a pixel matches these colors. */
  cost(color: Float32Array, i: number) {
    let likely = 0, least = Infinity;
    for (let pass = 0; pass < 2; pass++) for (let k = 0; k < COMPONENTS; k++) {
      if (this.base[k] === Infinity) continue;
      const r = color[i * 3] - this.mean[k * 3], g = color[i * 3 + 1] - this.mean[k * 3 + 1], b = color[i * 3 + 2] - this.mean[k * 3 + 2];
      const m = this.inverse, at = k * 6;
      const cost = this.base[k] + 0.5 * (r * r * m[at] + g * g * m[at + 3] + b * b * m[at + 5]) + r * g * m[at + 1] + r * b * m[at + 2] + g * b * m[at + 4];
      if (!pass) least = Math.min(least, cost);
      else likely += Math.exp(least - cost);
    }
    return least === Infinity ? 60 : least - Math.log(likely);
  }
}

/**
 * Split a grid in two where the combined price is lowest (Boykov and Kolmogorov's
 * maximum flow). `pull` above zero prefers the first side. Returns 1 for that side.
 */
export function splitGrid(width: number, height: number, pull: Float32Array, links: Float32Array[]) {
  // One spare column and row on each side saves checking for the border.
  const w = width + 2, n = w * (height + 2);
  const offsets = [1, -1, w, -w, w + 1, -w - 1, w - 1, 1 - w];
  const room = offsets.map(() => new Float32Array(n)), end = new Float32Array(n);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x, p = (y + 1) * w + x + 1;
    end[p] = pull[i];
    const ahead = [x < width - 1, y < height - 1, x < width - 1 && y < height - 1, x > 0 && y < height - 1];
    for (let d = 0; d < 4; d++) if (ahead[d]) {
      room[d * 2][p] = links[d][i];
      room[d * 2 + 1][p + offsets[d * 2]] = links[d][i];
    }
  }
  const NONE = -1, ROOT = 8;
  const side = new Uint8Array(n), parent = new Int8Array(n).fill(NONE), waiting = new Uint8Array(n);
  const stamp = new Int32Array(n), distance = new Int32Array(n);
  const queue = new Int32Array(n + 1);
  let head = 0, tail = 0, time = 0;
  const activate = (p: number) => {
    if (waiting[p]) return;
    waiting[p] = 1;
    queue[tail] = p;
    tail = tail === n ? 0 : tail + 1;
  };
  for (let p = 0; p < n; p++) if (end[p]) {
    side[p] = end[p] > 0 ? 1 : 2;
    parent[p] = ROOT;
    distance[p] = 1;
    activate(p);
  }
  const orphans: number[] = [];
  const augment = (from: number, way: number, to: number) => {
    let most = room[way][from];
    for (let p = from; ; p += offsets[parent[p]]) {
      if (parent[p] === ROOT) { most = Math.min(most, end[p]); break; }
      most = Math.min(most, room[parent[p] ^ 1][p + offsets[parent[p]]]);
    }
    for (let p = to; ; p += offsets[parent[p]]) {
      if (parent[p] === ROOT) { most = Math.min(most, -end[p]); break; }
      most = Math.min(most, room[parent[p]][p]);
    }
    room[way][from] -= most;
    room[way ^ 1][to] += most;
    for (let p = from; ;) {
      const up = parent[p];
      if (up === ROOT) { end[p] -= most; if (end[p] <= 1e-6) { end[p] = 0; parent[p] = NONE; orphans.push(p); } break; }
      const q = p + offsets[up];
      room[up][p] += most;
      if ((room[up ^ 1][q] -= most) <= 1e-6) { room[up ^ 1][q] = 0; parent[p] = NONE; orphans.push(p); }
      p = q;
    }
    for (let p = to; ;) {
      const up = parent[p];
      if (up === ROOT) { end[p] += most; if (end[p] >= -1e-6) { end[p] = 0; parent[p] = NONE; orphans.push(p); } break; }
      const q = p + offsets[up];
      room[up ^ 1][q] += most;
      if ((room[up][p] -= most) <= 1e-6) { room[up][p] = 0; parent[p] = NONE; orphans.push(p); }
      p = q;
    }
  };
  /** Find another way to a root for a pixel whose link was used up. */
  const adopt = (p: number) => {
    const own = side[p];
    let best = NONE, least = 1 << 30;
    for (let d = 0; d < 8; d++) {
      const q = p + offsets[d];
      if (side[q] !== own || parent[q] === NONE || !((own === 1 ? room[d ^ 1][q] : room[d][p]) > 0)) continue;
      let steps = 0, at = q, rooted = false;
      for (;;) {
        if (stamp[at] === time) { steps += distance[at]; rooted = true; break; }
        steps++;
        if (parent[at] === ROOT) { stamp[at] = time; distance[at] = 1; rooted = true; break; }
        if (parent[at] === NONE) break;
        at += offsets[parent[at]];
      }
      if (!rooted) continue;
      if (steps < least) { least = steps; best = d; }
      for (at = q; stamp[at] !== time; at += offsets[parent[at]]) { stamp[at] = time; distance[at] = steps--; }
    }
    if (best !== NONE) { parent[p] = best; stamp[p] = time; distance[p] = least + 1; return; }
    for (let d = 0; d < 8; d++) {
      const q = p + offsets[d];
      if (side[q] !== own) continue;
      if ((own === 1 ? room[d ^ 1][q] : room[d][p]) > 0) activate(q);
      if (parent[q] !== NONE && parent[q] !== ROOT && q + offsets[parent[q]] === p) { parent[q] = NONE; orphans.push(q); }
    }
    side[p] = 0;
  };
  while (head !== tail) {
    const p = queue[head];
    if (!side[p]) { waiting[p] = 0; head = head === n ? 0 : head + 1; continue; }
    let met = false;
    for (let d = 0; d < 8; d++) {
      const q = p + offsets[d], own = side[p];
      if (!((own === 1 ? room[d][p] : room[d ^ 1][q]) > 0)) continue;
      if (!side[q]) { side[q] = own; parent[q] = d ^ 1; stamp[q] = stamp[p]; distance[q] = distance[p] + 1; activate(q); }
      else if (side[q] !== own) {
        if (own === 1) augment(p, d, q);
        else augment(q, d ^ 1, p);
        time++;
        while (orphans.length) adopt(orphans.pop()!);
        met = true;
        break;
      }
    }
    if (!met) { waiting[p] = 0; head = head === n ? 0 : head + 1; }
  }
  const first = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (side[(y + 1) * w + x + 1] === 1) first[y * width + x] = 1;
  return first;
}

/** The level that best separates two groups of values between 0 and 1. */
function threshold(values: Float32Array) {
  const bins = new Float64Array(256);
  for (const value of values) bins[Math.min(255, Math.max(0, (value * 255) | 0))]++;
  let total = 0, below = 0, count = 0, best = 0, at = 127;
  bins.forEach((amount, level) => { total += amount * level; });
  for (let level = 0; level < 255; level++) {
    count += bins[level];
    below += bins[level] * level;
    if (!count || count === values.length) continue;
    const gap = below / count - (total - below) / (values.length - count);
    const score = count * (values.length - count) * gap * gap;
    if (score > best) { best = score; at = level; }
  }
  return (at + 0.5) / 255;
}

/** Flip patches that are too small to be a part of the subject or a gap in it. */
function tidy(mask: Uint8Array, w: number, h: number, painted: Uint8Array) {
  for (const value of [1, 0]) {
    const seen = new Uint8Array(mask.length), parts: number[][] = [];
    for (let start = 0; start < mask.length; start++) {
      if (seen[start] || mask[start] !== value) continue;
      const part = [start];
      seen[start] = 1;
      for (let at = 0; at < part.length; at++) {
        const i = part[at], x = i % w;
        for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
          if (j >= 0 && j < mask.length && !seen[j] && mask[j] === value) { seen[j] = 1; part.push(j); }
      }
      parts.push(part);
    }
    const largest = Math.max(0, ...parts.map((part) => part.length));
    const least = value ? Math.max(largest * 0.04, w * h * 0.0008) : w * h * 0.0006;
    for (const part of parts)
      if (part.length < least && part.length < largest && !part.some((i) => painted[i])) for (const i of part) mask[i] = 1 - value;
  }
}

type Small = ReturnType<typeof shrink>;
/** Guess the subject from what stands out, with no help from the person. */
function guess({ color, width: w, height: h }: Small) {
  const n = w * h, rim = new Uint8Array(n), side = (x: number) => x < 2 || x >= w - 2;
  // People usually frame a photo with background along the top and sides. The subject often
  // runs off the bottom, so a bottom pixel only counts when its color is also seen elsewhere.
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y < 2 || (side(x) && y < h * 0.8)) rim[y * w + x] = 1;
  const known = new Colors();
  known.learn(color, rim, 1);
  const costs = Float32Array.from(rim, (_, i) => known.cost(color, i));
  const usual = costs.filter((_, i) => rim[i]).sort();
  const limit = usual[Math.floor(usual.length * 0.9)] + 2;
  const seeds = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (rim[i] || ((side(x) || y >= h - 2) && costs[i] < limit)) seeds[i] = 1;
  }
  const far = barrier(color, w, h, seeds), stands = new Float32Array(n);
  const top = Float32Array.from(far).sort()[Math.floor(n * 0.97)] || 1;
  // A color that never appears around the rim is strong evidence on its own.
  const strange = blur(costs.map((cost) => smooth(limit, limit + 8, cost)), w, h, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, dx = (x / w - 0.5) / 0.55, dy = (y / h - 0.55) / 0.65;
    stands[i] = (Math.min(1, far[i] / top) * 0.35 + strange[i] * 0.65) * Math.exp(-0.25 * (dx * dx + dy * dy));
  }
  // On an empty wall nothing differs enough, and any split would be arbitrary.
  const plain = top < 60 && strange.reduce((sum, value) => sum + (value > 0.5 ? 1 : 0), 0) < n * 0.002;
  const level = plain ? 2 : threshold(stands);
  return { mask: Uint8Array.from(stands, (value) => value > level ? 1 : 0), lean: stands.map((value, i) => (value - level) * 10 - (seeds[i] ? 4 : 0)), match: 1 };
}
/** Start from the current cutout and follow what was painted on it. */
function follow({ color, painted, width: w, height: h }: Small, pixels: Pixels, current: Uint8ClampedArray) {
  const n = w * h, before = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++)
    if (current[Math.min(pixels.height - 1, ((y + 0.5) * pixels.height / h) | 0) * pixels.width + Math.min(pixels.width - 1, ((x + 0.5) * pixels.width / w) | 0)] > 127) before[y * w + x] = 1;
  // Paint spreads to nearby pixels of a similar color and stops where the color changes.
  const spread = (hint: number) => {
    if (!painted.includes(hint)) return new Float32Array(n);
    const here = painted.map((value) => value === hint ? 1 : 0), gaps = barrier(color, w, h, here), steps = new Float32Array(n);
    for (let i = 0; i < n; i++) steps[i] = here[i] ? 0 : 1e6;
    for (let i = 0; i < n; i++) steps[i] = Math.min(steps[i], i % w ? steps[i - 1] + 1 : 1e6, i >= w ? steps[i - w] + 1 : 1e6);
    for (let i = n - 1; i >= 0; i--) steps[i] = Math.min(steps[i], (i + 1) % w ? steps[i + 1] + 1 : 1e6, i < n - w ? steps[i + w] + 1 : 1e6);
    return gaps.map((gap, i) => Math.exp(-((gap / 34) ** 2)) * Math.exp(-steps[i] / (Math.max(w, h) * 0.4)));
  };
  const keep = spread(KEEP), remove = spread(REMOVE);
  const lean = Float32Array.from(before, (value, i) => (value ? 5 : -5) + (keep[i] - remove[i]) * 30);
  return { mask: Uint8Array.from(lean, (value, i) => painted[i] ? (painted[i] === KEEP ? 1 : 0) : value > 0 ? 1 : 0), lean, match: 0.2 };
}

/** Decide which pixels belong to the subject. */
function outline(pixels: Pixels, hints?: Uint8Array, current?: Uint8ClampedArray) {
  const small = shrink(pixels, OUTLINE_SIDE, hints), { color, painted, width: w, height: h } = small, n = w * h;
  const start = current ? follow(small, pixels, current) : guess(small), { lean, match } = start;
  let mask = start.mask;

  // Neighbors that look alike should end up on the same side.
  const ways = [[1, 0], [0, 1], [1, 1], [-1, 1]], links = ways.map(() => new Float32Array(n));
  let sum = 0, pairs = 0;
  ways.forEach(([dx, dy], d) => {
    for (let y = 0; y < h - dy; y++) for (let x = Math.max(0, -dx); x < w - Math.max(0, dx); x++) {
      const i = (y * w + x) * 3, j = ((y + dy) * w + x + dx) * 3;
      const gap = (color[i] - color[j]) ** 2 + (color[i + 1] - color[j + 1]) ** 2 + (color[i + 2] - color[j + 2]) ** 2;
      links[d][i / 3] = gap;
      sum += gap;
      pairs++;
    }
  });
  const soften = pairs / (2 * sum + 1e-3);
  ways.forEach(([dx, dy], d) => {
    for (let i = 0; i < n; i++) links[d][i] = (2 + 45 * Math.exp(-soften * links[d][i])) / Math.hypot(dx, dy);
  });
  const subject = new Colors(), backdrop = new Colors(), pull = new Float32Array(n);
  for (let round = 0; round < 4; round++) {
    const members = mask.reduce((total, value) => total + value, 0);
    if (members < 8 || members > n - 8) break;
    subject.learn(color, mask, 1);
    backdrop.learn(color, mask, 0);
    for (let i = 0; i < n; i++) pull[i] = painted[i] ? (painted[i] === KEEP ? 1e4 : -1e4)
      : Math.max(-30, Math.min(30, backdrop.cost(color, i) - subject.cost(color, i))) * match + lean[i];
    const next = splitGrid(w, h, pull, links);
    const same = next.every((value, i) => value === mask[i]);
    mask = next;
    if (same) break;
  }
  tidy(mask, w, h, painted);
  return { mask, width: w, height: h };
}

/** Average each value with its neighbors up to `radius` away. The cost does not depend on the radius. */
function blur(source: Float32Array, w: number, h: number, radius: number) {
  const across = new Float32Array(source.length), out = new Float32Array(source.length);
  for (let y = 0; y < h; y++) {
    let sum = 0, count = 0;
    const row = y * w;
    for (let x = 0; x < Math.min(radius, w); x++) { sum += source[row + x]; count++; }
    for (let x = 0; x < w; x++) {
      if (x + radius < w) { sum += source[row + x + radius]; count++; }
      if (x - radius > 0) { sum -= source[row + x - radius - 1]; count--; }
      across[row + x] = sum / count;
    }
  }
  const sums = new Float64Array(w);
  let count = 0;
  for (let y = 0; y < Math.min(radius, h); y++) { for (let x = 0; x < w; x++) sums[x] += across[y * w + x]; count++; }
  for (let y = 0; y < h; y++) {
    if (y + radius < h) { for (let x = 0; x < w; x++) sums[x] += across[(y + radius) * w + x]; count++; }
    if (y - radius > 0) { for (let x = 0; x < w; x++) sums[x] -= across[(y - radius - 1) * w + x]; count--; }
    for (let x = 0; x < w; x++) out[y * w + x] = sums[x] / count;
  }
  return out;
}

const reachOf = (w: number, h: number) => Math.max(2, Math.round(Math.max(w, h) * 0.014));
/** Typical colors around every pixel, taken only from the places marked as sure. */
function typical({ data, width: w, height: h }: Pixels, sure: (i: number) => boolean) {
  const n = w * h, reach = reachOf(w, h);
  const weight = new Float32Array(n), colors = [0, 1, 2].map(() => new Float32Array(n)), square = new Float32Array(n);
  for (let i = 0; i < n; i++) if (sure(i) && data[i * 4 + 3] > 127) {
    weight[i] = 1;
    for (let c = 0; c < 3; c++) { colors[c][i] = data[i * 4 + c]; square[i] += data[i * 4 + c] ** 2; }
  }
  // A faint wide blur fills places where the near one finds nothing.
  const spread = (values: Float32Array) => {
    const near = blur(blur(values, w, h, reach), w, h, reach), wide = blur(blur(values, w, h, reach * 4), w, h, reach * 4);
    for (let i = 0; i < n; i++) near[i] += wide[i] * 0.02;
    return near;
  };
  const total = spread(weight), means = colors.map(spread), noise = spread(square);
  for (let i = 0; i < n; i++) {
    const share = total[i] || 1;
    noise[i] /= share;
    for (const mean of means) { mean[i] /= share; noise[i] -= mean[i] ** 2; }
  }
  return { total, means, noise };
}

/** Turn a hard outline into soft edges by comparing each pixel with the colors on both sides. */
function soften(pixels: Pixels, hard: ReturnType<typeof outline>) {
  const { data, width: w, height: h } = pixels, n = w * h;
  const inside = new Float32Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const sx = Math.max(0, Math.min(hard.width - 1, (x + 0.5) * hard.width / w - 0.5)), sy = Math.max(0, Math.min(hard.height - 1, (y + 0.5) * hard.height / h - 0.5));
    const x0 = sx | 0, y0 = sy | 0, x1 = Math.min(hard.width - 1, x0 + 1), y1 = Math.min(hard.height - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
    const at = (cx: number, cy: number) => hard.mask[cy * hard.width + cx];
    inside[y * w + x] = (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) + (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
  }
  const reach = reachOf(w, h);
  const depth = blur(blur(inside, w, h, reach), w, h, reach);
  const front = typical(pixels, (i) => depth[i] > 0.97), back = typical(pixels, (i) => depth[i] < 0.03);
  const rough = new Float32Array(n), light = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const at = i * 4;
    light[i] = (data[at] * 0.2126 + data[at + 1] * 0.7152 + data[at + 2] * 0.0722) / 255;
    if (depth[i] <= 0.004 || depth[i] >= 0.996 || front.total[i] < 1e-5 || back.total[i] < 1e-5) { rough[i] = inside[i]; continue; }
    let along = 0, apart = 0;
    for (let c = 0; c < 3; c++) {
      const gap = front.means[c][i] - back.means[c][i];
      along += (data[at + c] - back.means[c][i]) * gap;
      apart += gap * gap;
    }
    const raw = Math.max(0, Math.min(1, along / (apart + 1)));
    // Texture strays from its typical color, so small shares may only be noise.
    const strayBack = Math.min(0.42, 1.6 * Math.sqrt(Math.max(0, back.noise[i]) / 3 / (apart + 1)));
    const strayFront = Math.min(0.42, 1.2 * Math.sqrt(Math.max(0, front.noise[i]) / 3 / (apart + 1)));
    const share = Math.max(0, Math.min(1, (raw - strayBack) / (1 - strayBack - strayFront)));
    // A real soft edge is a blend of both sides. Anything else belongs to one of them.
    let miss = 0;
    for (let c = 0; c < 3; c++)
      miss += (data[at + c] - back.means[c][i] - raw * (front.means[c][i] - back.means[c][i])) ** 2;
    // Busy or similar colors say little, so the outline decides there.
    const trust = apart / (apart + 2.5 * (Math.max(0, front.noise[i]) + Math.max(0, back.noise[i]) + Math.max(0, miss - 200)) + 300);
    // The further from the outline, the stronger the evidence must be.
    const expected = smooth(0.2, 0.8, depth[i]);
    const strict = share * smooth(0, 0.22, depth[i]);
    const filled = 1 - (1 - strict) * smooth(0, 0.35, 1 - depth[i]);
    const certain = smooth(0.35, 0.8, trust);
    rough[i] = filled * certain + (inside[i] * 0.7 + expected * 0.3) * (1 - certain);
  }
  // Let the final edge follow the picture's own detail instead of the noise in each pixel.
  const radius = Math.max(1, Math.round(Math.max(w, h) / 420));
  const product = new Float32Array(n), square = new Float32Array(n);
  for (let i = 0; i < n; i++) { product[i] = light[i] * rough[i]; square[i] = light[i] * light[i]; }
  const meanLight = blur(light, w, h, radius), meanRough = blur(rough, w, h, radius);
  const meanProduct = blur(product, w, h, radius), meanSquare = blur(square, w, h, radius);
  for (let i = 0; i < n; i++) {
    const slope = (meanProduct[i] - meanLight[i] * meanRough[i]) / (meanSquare[i] - meanLight[i] ** 2 + 4e-4);
    product[i] = slope;
    square[i] = meanRough[i] - slope * meanLight[i];
  }
  const slope = blur(product, w, h, radius), shift = blur(square, w, h, radius);
  const alpha = new Uint8ClampedArray(n);
  for (let i = 0; i < n; i++) {
    const value = (slope[i] * light[i] + shift[i]) * 0.5 + rough[i] * 0.5;
    alpha[i] = (smooth(0.03, 0.97, value) * 0.35 + Math.max(0, Math.min(1, (value - 0.04) / 0.92)) * 0.65) * data[i * 4 + 3];
  }
  return alpha;
}

/**
 * Separate the subject from its background. Returns how much of each pixel belongs to the
 * subject, from 0 to 255.
 */
export const findSubject = (pixels: Pixels) => soften(pixels, outline(pixels));

/** Update a cutout after painting KEEP or REMOVE on it. Only the areas touched by `stroke` change. */
export function refineSubject(pixels: Pixels, current: Uint8ClampedArray, hints: Uint8Array, stroke: Uint8Array) {
  const { width: w, height: h } = pixels, n = w * h;
  const next = soften(pixels, outline(pixels, hints, current));
  const changed = new Float32Array(n), queue: number[] = [];
  for (let i = 0; i < n; i++) if (stroke[i]) { changed[i] = 1; queue.push(i); }
  for (let at = 0; at < queue.length; at++) {
    const i = queue[at], x = i % w;
    for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w])
      if (j >= 0 && j < n && !changed[j] && (next[j] > 127) !== (current[j] > 127)) { changed[j] = 1; queue.push(j); }
  }
  // Include the soft edge around everything that changed.
  const near = blur(changed, w, h, reachOf(w, h));
  return next.map((value, i) => near[i] > 1e-6 ? value : current[i]);
}

/**
 * The subject's own color along soft edges, as RGBA. Drawn over the photo before the mask
 * is applied, it stops the old background from tinting hair and blurred edges.
 */
export function edgeColors(pixels: Pixels, alpha: Uint8ClampedArray) {
  const { total, means } = typical(pixels, (i) => alpha[i] > 250), edge = new Uint8ClampedArray(alpha.length * 4);
  for (let i = 0; i < alpha.length; i++) {
    const share = alpha[i] / (pixels.data[i * 4 + 3] || 255);
    if (share < 0.01 || share > 0.99 || total[i] < 1e-5) continue;
    for (let c = 0; c < 3; c++) edge[i * 4 + c] = means[c][i];
    edge[i * 4 + 3] = (1 - share) * 255;
  }
  return edge;
}
