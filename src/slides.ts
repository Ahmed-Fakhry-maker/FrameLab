// What plays when in a presentation. No browser code, so Node checks can use it directly.
import { isArtboard } from "./schema.ts";
import type { Entrance, EntranceEffect, Page, SlideAudio, SlideSettings, Transition } from "./schema.ts";

export const transitionNames: Record<Transition, string> = {
  none: "None", fade: "Fade", push: "Push", wipe: "Wipe", zoom: "Zoom",
};
export const effectNames: Record<EntranceEffect, string> = {
  appear: "Appear", fade: "Fade in", rise: "Rise up", slide: "Slide in", grow: "Grow", wipe: "Wipe in",
};
export const startNames: Record<Entrance["start"], string> = {
  click: "On click", with: "With the previous one", after: "After the previous one",
};
export const TRANSITION_SECONDS = 0.6, ENTRANCE_SECONDS = 0.6;

export const slideOf = (page: Page): SlideSettings => page.meta?.slide ?? {};
/** Change some settings of a slide, dropping the ones set back to undefined. */
export function withSlide(page: Page, change: Partial<SlideSettings>): Page["meta"] {
  const slide = Object.fromEntries(Object.entries({ ...slideOf(page), ...change }).filter(([, value]) => value !== undefined));
  const { slide: _, ...meta } = page.meta ?? {};
  return Object.keys(slide).length ? { ...meta, slide: slide as SlideSettings } : Object.keys(meta).length ? meta : undefined;
}

/** The slides that play, in order. Skipped ones stay in the project. */
export const playable = (pages: Page[]) => pages.filter((page) => isArtboard(page) && !slideOf(page).skip);

type Animated = { id: string; entrance: Entrance };
/** Layers in the order they appear. Layers nobody has ordered follow the layer list. */
export const byOrder = <T extends { entrance?: Entrance }>(layers: T[]) =>
  layers.map((layer, index) => ({ layer, index }))
    .filter(({ layer }) => layer.entrance)
    .sort((a, b) => (a.layer.entrance!.order ?? a.index) - (b.layer.entrance!.order ?? b.index) || a.index - b.index)
    .map(({ layer }) => layer);

export type Cue = { id: string; effect: EntranceEffect; at: number; seconds: number };
/** Entrances that run together after one click. The first group starts with the slide. */
export type Step = { cues: Cue[]; seconds: number };
export function timeline(layers: { id: string; entrance?: Entrance }[]): Step[] {
  const steps: Step[] = [{ cues: [], seconds: 0 }];
  let start = 0, end = 0;
  for (const { id, entrance } of byOrder(layers) as Animated[]) {
    if (entrance.start === "click") {
      steps.push({ cues: [], seconds: 0 });
      start = end = 0;
    }
    start = (entrance.start === "after" ? end : start) + (entrance.delay ?? 0);
    const seconds = entrance.effect === "appear" ? 0 : entrance.seconds ?? ENTRANCE_SECONDS, step = steps.at(-1)!;
    end = Math.max(end, start + seconds);
    step.cues.push({ id, effect: entrance.effect, at: start, seconds });
    step.seconds = end;
  }
  return steps;
}

/** The sound heard on a slide: its own, or one that an earlier slide keeps playing. */
export function soundOn(slides: Page[], index: number): SlideAudio | undefined {
  for (let at = index; at >= 0; at--) {
    const { audio } = slideOf(slides[at]);
    if (audio) return at === index || audio.keep ? audio : undefined;
  }
  return undefined;
}

export function moveItem<T>(items: T[], from: number, to: number): T[] {
  const next = [...items], [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, item);
  return next;
}

export const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
