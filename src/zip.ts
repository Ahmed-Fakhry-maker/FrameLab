// A zip file for downloading several pictures at once. Pictures are already compressed, so they are
// stored as they are. No browser code, so Node checks use it directly.
const table = Uint32Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});
function checksum(bytes: Uint8Array) {
  let sum = 0xffffffff;
  for (const byte of bytes) sum = table[(sum ^ byte) & 255] ^ (sum >>> 8);
  return (sum ^ 0xffffffff) >>> 0;
}
/** Two- and four-byte numbers, smallest part first. */
const bytes = (...fields: [size: 2 | 4, value: number][]) => Uint8Array.from(fields.flatMap(([size, value]) =>
  Array.from({ length: size }, (_, index) => (value >>> (index * 8)) & 255)));

export function zip(files: { name: string; data: Uint8Array<ArrayBuffer> }[]): Blob {
  const parts: Uint8Array<ArrayBuffer>[] = [], index: Uint8Array<ArrayBuffer>[] = [];
  let at = 0;
  for (const { name, data } of files) {
    const title = new TextEncoder().encode(name), shared: [2 | 4, number][] = [
      // Names are UTF-8, nothing is compressed, and the date is the earliest one a zip can hold.
      [2, 20], [2, 0x800], [2, 0], [2, 0], [2, 0x21], [4, checksum(data)], [4, data.length], [4, data.length], [2, title.length], [2, 0],
    ];
    const head = bytes([4, 0x04034b50], ...shared);
    index.push(bytes([4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), title);
    parts.push(head, title, data);
    at += head.length + title.length + data.length;
  }
  const size = index.reduce((sum, part) => sum + part.length, 0);
  return new Blob([...parts, ...index, bytes([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, size], [4, at], [2, 0])], { type: "application/zip" });
}
