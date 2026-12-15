// Brush strokes shared by the cutout and erase dialogs.
export type Stroke = { points: { x: number; y: number }[]; radius: number };
/** Add one stroke to a picture that has the size used for painting. */
export function drawStroke(canvas: HTMLCanvasElement, { points, radius }: Stroke, color: string) {
  const context = canvas.getContext("2d");
  if (!context) return;
  if (points.length < 2) {
    // Browsers may skip a line that goes nowhere, so a single dab is a circle.
    context.fillStyle = color;
    context.beginPath();
    context.arc(points[0].x, points[0].y, radius, 0, Math.PI * 2);
    context.fill();
    return;
  }
  context.strokeStyle = color;
  context.lineWidth = radius * 2;
  context.lineCap = context.lineJoin = "round";
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) context.lineTo(point.x, point.y);
  context.stroke();
}
export const clearPicture = (canvas: HTMLCanvasElement) => canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
