import type { Paint, Studio, TextStyle } from "./dsl.ts";

type Look = { title?: Partial<TextStyle>; details?: Partial<TextStyle>; /** Line under section titles, or null for none. */ rule?: Paint | null; gap?: number; upper?: boolean };

/** Writes one column from top to bottom, using the real height of every text. */
export class Column {
  private at = 0;
  private s: Studio;
  private x: number;
  private width: number;
  private look: Look;
  constructor(s: Studio, x: number, y: number, width: number, look: Look = {}) {
    this.s = s; this.x = x; this.y = y; this.width = width; this.look = look;
  }
  get y() { return this.at; }
  /** Whole pixels keep small text and thin lines crisp. */
  set y(value: number) { this.at = Math.ceil(value - 0.01); }
  text(value: string, name: string, style: TextStyle, gap = 0) {
    this.y += gap;
    this.y += this.s.text(value, this.x, this.y, this.width, { ...style, name }).height;
    return this;
  }
  title(value: string, first = false) {
    const { title, rule = "secondary", gap = 32, upper } = this.look;
    this.text(upper ? value.toUpperCase() : value, "Section title",
      { size: 19, font: "heading", weight: "700", color: "primary", line: 1.2, ...title }, first ? 0 : gap);
    if (rule) { this.s.rule(this.x, this.y + 5, this.width, rule); this.y += 6; }
    return this;
  }
  details(value: string, style: Partial<TextStyle> = {}, gap = 11) {
    return this.text(value, "Details", { size: 14, line: 1.5, ...this.look.details, ...style }, gap);
  }
}
