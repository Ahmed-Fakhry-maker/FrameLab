// Runs a presentation. Every wait is an animation, so pausing stops all of them at once:
// transitions, entrances, timed slides, sound, and video.
import { assetUrl, loadAssets } from "./assets.ts";
import { ASSET } from "./schema.ts";
import type { Page } from "./schema.ts";
import { slideOf, soundOn, TRANSITION_SECONDS } from "./slides.ts";
import { drawSlide, entranceFrames, transitionFrames } from "./slideView.ts";
import type { SlideView } from "./slideView.ts";

export type ShowState = { index: number; paused: boolean; ended: boolean; ready: boolean; blocked: boolean };

export class SlideShow {
  state: ShowState = { index: 0, paused: false, ended: false, ready: false, blocked: false };
  private views = new Map<number, Promise<SlideView>>();
  private current: SlideView | null = null;
  private step = 0;
  /** Raised whenever another slide is asked for, so work for the previous one can tell it is late. */
  private turn = 0;
  private running = new Set<Animation>();
  private playing = new Set<HTMLMediaElement>();
  private sound = new Audio();
  private timeUp = false;
  private stepsDone = false;
  private resize: ResizeObserver;
  private host: HTMLElement;
  private slides: Page[];
  private calm: boolean;
  private changed: (state: ShowState) => void;

  constructor(host: HTMLElement, slides: Page[], calm: boolean, changed: (state: ShowState) => void) {
    this.host = host;
    this.slides = slides;
    this.calm = calm;
    this.changed = changed;
    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
  }
  private update(change: Partial<ShowState>) {
    this.state = { ...this.state, ...change };
    this.changed(this.state);
  }
  private fit() {
    for (const slide of this.host.querySelectorAll<HTMLElement>(".show-slide")) {
      const width = Number(slide.dataset.width), height = Number(slide.dataset.height);
      slide.style.transform = `translate(-50%, -50%) scale(${Math.min(this.host.clientWidth / width, this.host.clientHeight / height)})`;
    }
  }
  private view(index: number) {
    let view = this.views.get(index);
    if (!view) {
      view = drawSlide(this.slides[index]).catch(() => {
        const frame = document.createElement("div");
        Object.assign(frame, { className: "show-frame show-problem", textContent: "This slide could not be shown." });
        return { page: this.slides[index], frame, steps: [{ cues: [], seconds: 0 }], parts: new Map(), videos: [] };
      });
      this.views.set(index, view);
    }
    return view;
  }
  /** Run an animation that pausing can stop. Without frames it is only a timer. */
  private run(target: HTMLElement, frames: Keyframe[], at: number, seconds: number, done?: () => void) {
    const animation = target.animate(frames, {
      delay: at * 1000, duration: Math.max(1, seconds * 1000), easing: frames.length ? "cubic-bezier(0.22, 0.7, 0.3, 1)" : "linear", fill: "backwards",
    });
    this.running.add(animation);
    animation.onfinish = () => { this.running.delete(animation); done?.(); };
    if (this.state.paused) animation.pause();
  }
  private clear() {
    for (const animation of this.running) { animation.onfinish = null; animation.cancel(); }
    this.running.clear();
  }
  private play(media: HTMLMediaElement) {
    this.playing.add(media);
    if (this.state.paused) return;
    media.play().catch((error: Error) => { if (error.name === "NotAllowedError") this.update({ blocked: true }); });
  }
  private stop(media: HTMLMediaElement) {
    this.playing.delete(media);
    media.pause();
  }
  private async listen(index: number) {
    const wanted = soundOn(this.slides, index), { sound } = this;
    if (!wanted) { this.stop(sound); sound.removeAttribute("src"); sound.dataset.src = ""; return; }
    sound.loop = !!wanted.loop;
    if (sound.dataset.src === wanted.src) return;
    this.stop(sound);
    sound.dataset.src = wanted.src;
    const id = wanted.src.slice(ASSET.length);
    if ((await loadAssets([id])).length || sound.dataset.src !== wanted.src) return;
    sound.src = assetUrl(id);
    this.play(sound);
  }

  /** Show a slide. `shown` is how many steps are already complete, where zero plays it from the start. */
  async go(index: number, shown = 0, animate = true) {
    const turn = ++this.turn, previous = this.current;
    // Loading can take a moment. The slide on screen stays, but nothing more may start from it.
    this.clear();
    if (this.state.paused) this.resume();
    this.update({ index, ended: false, ready: !!previous });
    const view = await this.view(index);
    if (turn !== this.turn) return;
    for (const video of previous?.videos ?? []) this.stop(video.element);
    for (const frame of [...this.host.children]) if (frame !== previous?.frame) frame.remove();
    this.current = view;
    this.timeUp = this.stepsDone = false;
    // Nothing has played yet, so skipping the transition starts with the first step.
    this.step = -1;
    const complete = shown >= view.steps.length ? view.steps.length : shown;
    view.steps.forEach(({ cues }, at) => cues.forEach(({ id }) => {
      view.parts.get(id)!.style.visibility = at < complete ? "" : "hidden";
    }));
    this.host.append(view.frame);
    this.fit();
    for (const video of view.videos) {
      video.element.currentTime = 0;
      const cue = view.steps.findIndex(({ cues }) => cues.some(({ id }) => id === video.id));
      if (cue < complete) this.play(video.element);
    }
    void this.listen(index);
    this.update({ ready: true });
    for (const key of [...this.views.keys()]) if (Math.abs(key - index) > 1) this.views.delete(key);

    const begin = () => {
      for (const frame of [...this.host.children]) if (frame !== view.frame) frame.remove();
      const { advance } = slideOf(view.page);
      if (advance) this.run(this.host, [], 0, advance, () => { this.timeUp = true; this.moveOn(); });
      if (complete) { this.step = complete - 1; this.settled(); }
      else this.playStep(0);
      // Get the next slide ready while this one is being talked about.
      if (index + 1 < this.slides.length) setTimeout(() => { if (turn === this.turn) void this.view(index + 1); }, 60);
    };
    const { transition = "none", seconds = TRANSITION_SECONDS } = slideOf(view.page);
    if (!animate || !previous || previous === view || transition === "none" || this.calm) { begin(); return; }
    const { enter, leave } = transitionFrames[transition];
    if (leave) this.run(previous.frame, leave, 0, seconds);
    this.run(view.frame, enter, 0, seconds, begin);
  }
  private playStep(at: number) {
    const view = this.current!, { cues, seconds } = view.steps[at];
    this.step = at;
    this.stepsDone = false;
    for (const cue of cues) {
      const part = view.parts.get(cue.id)!, video = view.videos.find(({ id }) => id === cue.id);
      part.style.visibility = "";
      // People who ask for less motion see layers appear at the same moments, without movement.
      const still = this.calm || cue.effect === "appear";
      this.run(part, still ? [{ opacity: 0 }, { opacity: 0 }] : entranceFrames(cue.effect, part, view.page), cue.at, still ? 0 : cue.seconds);
      if (video) this.run(this.host, [], 0, cue.at, () => this.play(video.element));
    }
    this.run(this.host, [], 0, seconds, () => this.settled());
  }
  private settled() {
    const last = this.step >= this.current!.steps.length - 1;
    if (!last && slideOf(this.current!.page).advance) { this.playStep(this.step + 1); return; }
    this.stepsDone = last;
    this.moveOn();
  }
  /** Timed slides wait for their entrances to finish. */
  private moveOn() { if (this.timeUp && this.stepsDone) this.next(true); }

  next(timed = false) {
    const { index, ended } = this.state;
    if (ended || !this.current) return;
    if (this.state.paused) this.resume();
    if (this.current.page !== this.slides[index]) return;
    if (this.step < this.current.steps.length - 1 && !timed) {
      // Finish what is still moving, then start the next step.
      const { advance } = slideOf(this.current.page), waiting = advance && !this.timeUp;
      this.clear();
      this.host.querySelectorAll(".show-frame").forEach((frame) => { if (frame !== this.current!.frame) frame.remove(); });
      for (const video of this.current.videos) if (this.current.steps[this.step]?.cues.some(({ id }) => id === video.id) && video.element.paused) this.play(video.element);
      if (waiting) this.run(this.host, [], 0, advance, () => { this.timeUp = true; this.moveOn(); });
      this.playStep(this.step + 1);
    } else if (index + 1 < this.slides.length) void this.go(index + 1);
    else this.finish();
  }
  back() {
    const { index, ended } = this.state;
    if (ended) void this.go(index, Infinity, false);
    else if (this.step > 0 && this.current?.page === this.slides[index]) void this.go(index, this.step, false);
    else if (index > 0) void this.go(index - 1, Infinity, false);
    else void this.go(0, 0, false);
  }
  private finish() {
    this.turn++;
    this.clear();
    for (const media of [...this.playing]) this.stop(media);
    this.sound.dataset.src = "";
    this.current = null;
    this.step = 0;
    this.host.replaceChildren();
    this.update({ ended: true, paused: false });
  }
  pause() {
    if (this.state.paused || this.state.ended) return;
    this.update({ paused: true });
    for (const animation of this.running) animation.pause();
    for (const media of this.playing) media.pause();
  }
  resume() {
    if (!this.state.paused) return;
    this.update({ paused: false, blocked: false });
    for (const animation of this.running) animation.play();
    for (const media of this.playing) if (!media.ended) this.play(media);
  }
  toggle() { if (this.state.paused) this.resume(); else this.pause(); }
  close() {
    this.turn++;
    this.clear();
    for (const media of [...this.playing, this.sound]) media.pause();
    this.sound.removeAttribute("src");
    this.resize.disconnect();
    this.views.clear();
    this.host.replaceChildren();
  }
}
