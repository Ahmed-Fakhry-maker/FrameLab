// The geometry behind automatic resizing, kept free of browser dependencies.
// Every edge on an axis goes through one monotone map, so objects that line up
// keep lining up, and objects that were apart stay apart.

/** A stretch of the axis that an object needs, and the length it needs after scaling. */
export type Cover = {
  start: number; end: number; need: number;
  /** May be squeezed, for shapes that can run behind other layers. */
  soft?: boolean;
  /** How readily spare room goes alongside this object instead of between objects. */
  give?: number;
};
export type Axis = {
  from: number;
  to: number;
  /** The scale content is drawn at. Empty space starts here, then takes up the difference. */
  scale: number;
  /** Panel edges and other positions that content must not cross. */
  edges: number[];
  covers: Cover[];
  /** How readily the space before and after all content stretches. */
  margins?: [number, number];
};

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

export function fitAxis({ from, to, scale, edges, covers, margins = [1, 1] }: Axis) {
  const stops = [0, from, ...edges, ...covers.flatMap(({ start, end }) => [start, end])]
    .map((value) => clamp(value, 0, from)).sort((a, b) => a - b)
    .filter((value, index, all) => !index || value - all[index - 1] > 0.01);
  stops[stops.length - 1] = from;
  const segments = stops.slice(1).map((end, index) => {
    const start = stops[index], length = end - start, middle = start + length / 2;
    let ratio = 0, soft = false, give = 1;
    for (const cover of covers) {
      if (cover.start >= middle || cover.end <= middle) continue;
      if (cover.soft) soft = true;
      else {
        ratio = Math.max(ratio, cover.need / (cover.end - cover.start));
        give = Math.min(give, cover.give ?? 0);
      }
    }
    if (ratio) return { least: length * ratio, natural: length * ratio, weight: length ** 1.6 * give, length };
    const natural = length * scale;
    const edge = index === 0 ? margins[0] : index === stops.length - 2 ? margins[1] : 1;
    // Large empty areas absorb most of a change, so related objects stay close together.
    return {
      length, natural, least: natural * (soft ? 0.6 : length < from * 0.02 ? 0.85 : 0.5),
      weight: length ** 1.6 * (soft ? 0.15 : 1) * edge,
    };
  });
  const sum = (pick: (segment: (typeof segments)[number]) => number) =>
    segments.reduce((total, segment) => total + pick(segment), 0);
  const least = sum(({ least }) => least), natural = sum(({ natural }) => natural);
  const weight = sum((segment) => segment.weight);
  const lengths = segments.map((segment) => {
    if (to < least) return segment.least * (to / least);
    if (to < natural) return segment.least + (segment.natural - segment.least) * ((to - least) / (natural - least));
    const share = weight ? segment.weight / weight : segment.length / from;
    return segment.natural + (to - natural) * share;
  });
  const targets = lengths.reduce((all, length) => [...all, all[all.length - 1] + length], [0]);
  const map = (value: number) => {
    if (value <= 0) return value * scale;
    if (value >= from) return to + (value - from) * scale;
    let index = 0;
    while (stops[index + 1] < value) index++;
    const span = stops[index + 1] - stops[index];
    return targets[index] + (span ? ((value - stops[index]) / span) * lengths[index] : 0);
  };
  return { map, fits: least <= to + 0.5 };
}
