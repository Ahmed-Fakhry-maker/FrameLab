export type Bounds = { left: number; top: number; width: number; height: number };
export type Guide = { x1: number; y1: number; x2: number; y2: number; label?: string };

// Work in document coordinates; callers convert the screen tolerance using zoom.
export function snapBounds(
  moving: Bounds,
  others: Bounds[],
  /** The artboard's edges, which a whiteboard does not have. */
  board: { width: number; height: number } | null,
  tolerance: number,
) {
  const guides: Guide[] = [];
  const delta = { x: 0, y: 0 };
  for (const axis of ["x", "y"] as const) {
    const horizontal = axis === "x";
    const start = (b: Bounds) => horizontal ? b.left : b.top;
    const size = (b: Bounds) => horizontal ? b.width : b.height;
    const cross = (b: Bounds) => horizontal ? b.top : b.left;
    const crossSize = (b: Bounds) => horizontal ? b.height : b.width;
    const line = (at: number, from: number, to: number): Guide => horizontal
      ? { x1: at, y1: from, x2: at, y2: to }
      : { x1: from, y1: at, x2: to, y2: at };
    let best = tolerance + Number.EPSILON;
    let chosen: Guide[] = [];
    const offer = (shift: number, lines: Guide[]) => {
      if (Math.abs(shift) <= tolerance && Math.abs(shift) < best) {
        best = Math.abs(shift);
        delta[axis] = shift;
        chosen = lines;
      }
    };
    const references = [...(board ? [{ left: 0, top: 0, ...board }] : []), ...others];
    for (const ref of references) {
      for (const anchor of [0, 0.5, 1]) {
        const at = start(ref) + size(ref) * anchor;
        for (const own of [0, 0.5, 1]) {
          offer(at - start(moving) - size(moving) * own, [line(
            at,
            Math.min(cross(ref), cross(moving)),
            Math.max(cross(ref) + crossSize(ref), cross(moving) + crossSize(moving)),
          )]);
        }
      }
    }
    // Only compare spacing between objects in the same row or column.
    const peers = others.filter((b) =>
      cross(b) < cross(moving) + crossSize(moving) &&
      cross(b) + crossSize(b) > cross(moving),
    ).sort((a, b) => start(a) - start(b));
    const gapLine = (a: number, b: number, at: number): Guide => ({
      ...(horizontal ? { x1: a, y1: at, x2: b, y2: at } : { x1: at, y1: a, x2: at, y2: b }),
      label: String(Math.round(b - a)),
    });
    for (let i = 0; i < peers.length - 1; i++) {
      const a = peers[i], b = peers[i + 1];
      const endA = start(a) + size(a), startB = start(b);
      const gap = startB - endA;
      if (gap < 0) continue;
      const at = cross(moving) + crossSize(moving) / 2;
      const middleGap = (gap - size(moving)) / 2;
      if (middleGap >= 0) {
        const pos = endA + middleGap;
        offer(pos - start(moving), [gapLine(endA, pos, at), gapLine(pos + size(moving), startB, at)]);
      }
      const after = startB + size(b) + gap;
      offer(after - start(moving), [gapLine(endA, startB, at), gapLine(startB + size(b), after, at)]);
      const before = start(a) - gap - size(moving);
      offer(before - start(moving), [gapLine(before + size(moving), start(a), at), gapLine(endA, startB, at)]);
    }
    guides.push(...chosen);
  }
  return { ...delta, guides };
}

export function dropPoint(client: { x: number; y: number }, rect: { left: number; top: number; width: number; height: number }, board: { width: number; height: number }) {
  return {
    x: (client.x - rect.left) * board.width / rect.width,
    y: (client.y - rect.top) * board.height / rect.height,
  };
}
