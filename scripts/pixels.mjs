// Read pixels from exported files without extra dependencies.
import zlib from "node:zlib";

/** Undo the per-row filters in PNG files. */
function unfilter(data, width, height, channels) {
  const stride = width * channels, out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = data[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const at = y * stride + x;
      const a = x >= channels ? out[at - channels] : 0, b = y ? out[at - stride] : 0;
      const c = x >= channels && y ? out[at - stride - channels] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const guess = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      out[at] = data[y * (stride + 1) + 1 + x] + guess;
    }
  }
  return out;
}

export function decodePng(file) {
  let at = 8, width, height, channels;
  const parts = [];
  while (at < file.length) {
    const length = file.readUInt32BE(at), type = file.toString("latin1", at + 4, at + 8), data = file.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      channels = { 2: 3, 6: 4 }[data[9]];
      if (data[8] !== 8 || !channels || data[12]) throw new Error("Unsupported PNG");
    }
    if (type === "IDAT") parts.push(data);
    at += length + 12;
  }
  return { width, height, channels, data: unfilter(zlib.inflateSync(Buffer.concat(parts)), width, height, channels) };
}

/** Average color difference per channel, and the share of pixels that clearly differ. */
export function compare(a, b) {
  if (a.width !== b.width || a.height !== b.height) throw new Error(`Size differs: ${a.width}×${a.height} and ${b.width}×${b.height}`);
  let total = 0, clear = 0;
  const pixels = a.width * a.height;
  for (let i = 0; i < pixels; i++) {
    let most = 0;
    for (let c = 0; c < 3; c++) {
      const difference = Math.abs(a.data[i * a.channels + c] - b.data[i * b.channels + c]);
      total += difference;
      most = Math.max(most, difference);
    }
    if (most > 40) clear++;
  }
  return { mean: total / pixels / 3, clear: clear / pixels };
}
