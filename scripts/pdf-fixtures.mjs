// PDF files for checking imports: paragraphs, pictures, covered text, scans, mixed sizes, and passwords.
import fs from "node:fs";
import { createHash } from "node:crypto";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { degrees, PDFDocument, rgb, StandardFonts } from "pdf-lib";

const photo = "public/images/garden.jpg";
const words = "Water in the morning, look closely, and write down what changed since the last time you stood here.";

/** Four pages: a report, one with awkward parts, a scan, and a wide page in another size. */
export async function samplePdf() {
  const pdf = await PDFDocument.create(), serif = await pdf.embedFont(StandardFonts.TimesRoman), bold = await pdf.embedFont(StandardFonts.HelveticaBold), sans = await pdf.embedFont(StandardFonts.Helvetica);
  const picture = await pdf.embedJpg(fs.readFileSync(photo));
  const report = pdf.addPage([595, 842]);
  report.drawText("Garden report", { x: 60, y: 740, size: 32, font: bold, color: rgb(0.1, 0.3, 0.2) });
  report.drawText(`${words} ${words}`, { x: 60, y: 690, size: 12, font: serif, maxWidth: 440, lineHeight: 17 });
  report.drawImage(picture, { x: 60, y: 380, width: 300, height: 200 });
  report.drawLine({ start: { x: 60, y: 350 }, end: { x: 535, y: 350 }, thickness: 2, color: rgb(0.8, 0.2, 0.1) });
  report.drawText("Total: 1,250 plants", { x: 60, y: 320, size: 12, font: serif });

  const awkward = pdf.addPage([595, 842]);
  awkward.drawText("Public sentence", { x: 60, y: 740, size: 14, font: sans });
  awkward.drawText("Secret salary 98000", { x: 60, y: 700, size: 14, font: sans });
  awkward.drawRectangle({ x: 55, y: 694, width: 160, height: 20, color: rgb(0, 0, 0) });
  awkward.drawText("Sideways label", { x: 300, y: 500, size: 14, font: sans, rotate: degrees(90) });
  awkward.drawRectangle({ x: 60, y: 560, width: 200, height: 60, color: rgb(0.9, 0.95, 0.9), borderColor: rgb(0.2, 0.4, 0.3), borderWidth: 1 });
  awkward.drawText("On a colored box", { x: 75, y: 585, size: 14, font: sans });

  // Paper that went through a scanner is one picture of a page.
  const canvas = createCanvas(1240, 1754), pen = canvas.getContext("2d"), leaf = await loadImage(fs.readFileSync(photo));
  pen.fillStyle = "#f4f1ea"; pen.fillRect(0, 0, 1240, 1754);
  pen.fillStyle = "#333"; pen.font = "48px sans-serif"; pen.fillText("A letter from 1974", 150, 220);
  pen.drawImage(leaf, 150, 900, 600, 400);
  const scan = pdf.addPage([595, 842]);
  scan.drawImage(await pdf.embedJpg(canvas.toBuffer("image/jpeg", 85)), { x: 0, y: 0, width: 595, height: 842 });

  const wide = pdf.addPage([960, 540]);
  wide.drawText("A wide page", { x: 80, y: 260, size: 40, font: bold });
  return pdf.save({ useObjectStreams: false });
}

// The standard password protection of older PDF files, written by hand because pdf-lib cannot do it.
const PAD = Buffer.from("28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A", "hex");
const md5 = (...parts) => createHash("md5").update(Buffer.concat(parts)).digest();
function rc4(key, data) {
  const state = Uint8Array.from({ length: 256 }, (_, index) => index);
  for (let i = 0, j = 0; i < 256; i++) { j = (j + state[i] + key[i % key.length]) & 255; [state[i], state[j]] = [state[j], state[i]]; }
  let i = 0, j = 0;
  return Buffer.from(data.map((byte) => { i = (i + 1) & 255; j = (j + state[i]) & 255; [state[i], state[j]] = [state[j], state[i]]; return byte ^ state[(state[i] + state[j]) & 255]; }));
}
const padded = (password) => Buffer.concat([Buffer.from(password, "latin1"), PAD]).subarray(0, 32);
/** One page that says `text`. An empty password with `permissions` makes a file that opens but forbids copying. */
export function lockedPdf(text, password, permissions = -4) {
  const id = Buffer.from("00112233445566778899aabbccddeeff", "hex"), flags = Buffer.alloc(4);
  flags.writeInt32LE(permissions);
  const owner = rc4(md5(padded("owner")).subarray(0, 5), padded(password)), key = md5(padded(password), owner, flags, id).subarray(0, 5), user = rc4(key, PAD);
  const content = rc4(md5(key, Buffer.from([4, 0, 0, 0, 0])).subarray(0, 10), Buffer.from(`BT /F1 24 Tf 72 700 Td (${text}) Tj ET`));
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    Buffer.concat([Buffer.from(`<< /Length ${content.length} >>\nstream\n`), content, Buffer.from("\nendstream")]),
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Filter /Standard /V 1 /R 2 /O <${owner.toString("hex")}> /U <${user.toString("hex")}> /P ${permissions} >>`,
  ];
  const parts = [Buffer.from("%PDF-1.4\n")], starts = [];
  let at = parts[0].length;
  const add = (part) => { const bytes = Buffer.from(part); parts.push(bytes); at += bytes.length; };
  objects.forEach((object, index) => { starts.push(at); add(`${index + 1} 0 obj\n`); add(object); add("\nendobj\n"); });
  const table = at;
  add(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((start) => `${String(start).padStart(10, "0")} 00000 n \n`).join("")}`);
  add(`trailer << /Size ${objects.length + 1} /Root 1 0 R /Encrypt 6 0 R /ID [<${id.toString("hex")}> <${id.toString("hex")}>] >>\nstartxref\n${table}\n%%EOF`);
  return Buffer.concat(parts);
}
