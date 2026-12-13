import type { Definition } from "./dsl.ts";
import { clay, cobalt, coral, forest, ink, night, plum, sky, stone, teal } from "./themes.ts";

// 16:9 slides.
export const slides: Definition[] = [
  {
    id: "slide-title", name: "Opening title", tags: ["title", "cover", "presentation", "pitch"], theme: cobalt,
    draw(s) {
      s.image("ribbons", 0, 0, 1920, 1080, { focal: { x: 0.5, y: 0.5 } });
      s.logo(110, 890, 96, { light: true });
      s.stack(110, 100, 1060, [
        ["A calmer way to plan the week", { size: 148, font: "heading", weight: "700", color: "background", line: 0.98, spacing: -50 }],
        ["Product review, spring quarter", { size: 42, color: "background", gap: 34 }],
      ]);
    },
  },
  {
    id: "slide-agenda", name: "Agenda", tags: ["agenda", "list", "meeting", "contents"], theme: ink,
    draw(s) {
      s.box(0, 0, 640, 1080, "accent", { name: "Side panel" });
      s.text("Agenda", 100, 96, 500, { size: 120, font: "heading", weight: "700", color: "primary", spacing: -45 });
      s.text("Ninety minutes, one break", 100, 930, 480, { size: 38, color: "primary" });
      const rows = [["09:00", "Where we are"], ["09:20", "What customers told us"], ["09:50", "Three options"], ["10:15", "Decide and assign"]];
      rows.forEach(([time, topic], i) => {
        const y = 140 + i * 215;
        s.text(time, 740, y + 8, 200, { size: 44, color: "secondary" });
        s.text(topic, 960, y, 840, { size: 62, font: "heading", weight: "700", color: "primary", spacing: -15 });
        if (i < 3) s.box(740, y + 140, 1060, 2, "secondary", { opacity: 0.5, name: "Rule" });
      });
    },
  },
  {
    id: "slide-section", name: "Section break", tags: ["section", "divider", "chapter", "bold"], theme: coral,
    draw(s) {
      s.fill("primary");
      s.circle(1640, 540, 560, "secondary", { name: "Large circle" });
      s.text("2", 1380, 190, 440, { size: 620, font: "heading", weight: "700", color: "primary", align: "center", line: 1 });
      s.stack(110, 540, 900, [
        ["What people\nactually need", { size: 136, font: "heading", weight: "700", color: "background", line: 1, spacing: -45 }],
        ["Findings from thirty conversations", { size: 42, color: "background", gap: 36 }],
      ], "middle");
    },
  },
  {
    id: "slide-photo-text", name: "Picture and story", tags: ["photo", "content", "story", "two columns"], theme: forest,
    draw(s) {
      s.image("garden", 960, 0, 960, 1080, { focal: { x: 0.5, y: 0.5 } });
      s.stack(110, 540, 740, [
        ["Start with good soil", { size: 112, font: "heading", color: "primary", line: 1.02 }],
        { rule: 120, gap: 38, weight: 6 },
        ["Healthy plants begin below the surface. We spent the first season feeding the ground and planting nothing at all.", { size: 38, gap: 38, line: 1.4 }],
      ], "middle");
    },
  },
  {
    id: "slide-three-points", name: "Three points", tags: ["three", "columns", "features", "content"], theme: teal,
    async draw(s) {
      s.text("Why it works", 110, 92, 1300, { size: 104, font: "heading", color: "primary" });
      const points = [["leaf", "Grown nearby", "Every ingredient travels less than forty kilometres."], ["users", "Run by members", "The people who shop here also set the prices."], ["heart", "Built to last", "Surplus goes back into the shop, never out of town."]];
      for (const [i, [icon, title, detail]] of points.entries()) {
        const x = 110 + i * 580;
        s.box(x, 330, 540, 610, "secondary", { round: 32, opacity: 0.4, name: `Card ${i + 1}` });
        await s.icon(icon, x + 52, 384, 92, "primary");
        s.stack(x + 52, 560, 440, [
          [title, { size: 54, font: "heading", color: "primary" }],
          [detail, { size: 35, gap: 18, line: 1.4 }],
        ]);
      }
    },
  },
  {
    id: "slide-big-number", name: "One big number", tags: ["number", "data", "statistics", "impact"], theme: night,
    draw(s) {
      s.text("72%", 90, 130, 1100, { size: 560, font: "heading", weight: "700", color: "accent", line: 0.9, spacing: -80 });
      s.stack(110, 780, 1000, [
        ["finished the course in their first month", { size: 66, font: "heading", color: "primary", line: 1.1, spacing: -20 }],
        ["Up from 41% before the redesign", { size: 38, gap: 20 }],
      ]);
      [0.41, 0.48, 0.59, 0.66, 0.72].forEach((value, i) =>
        s.box(1270 + i * 112, 940 - value * 900, 76, value * 900, i === 4 ? "accent" : "secondary", { name: `Bar ${i + 1}`, opacity: i === 4 ? 1 : 0.55 }));
    },
  },
  {
    id: "slide-quote", name: "Pull quote", tags: ["quote", "testimonial", "words", "people"], theme: plum,
    draw(s) {
      s.image("portrait-sage", 0, 0, 660, 1080, { focal: { x: 0.5, y: 0.48 } });
      s.stack(780, 540, 1030, [
        ["“I stopped dreading Mondays, and I did not expect that from a spreadsheet.”", { size: 88, font: "heading", color: "primary", line: 1.12 }],
        ["Daniel Reyes, school administrator", { size: 38, gap: 46 }],
      ], "middle");
    },
  },
  {
    id: "slide-timeline", name: "Roadmap", tags: ["timeline", "roadmap", "plan", "milestones"], theme: sky,
    draw(s) {
      s.text("What happens next", 110, 92, 1500, { size: 96, font: "heading", weight: "700", color: "primary", spacing: -30 });
      s.box(110, 580, 1700, 8, "secondary", { name: "Timeline" });
      const steps = [["April", "Pilot", "Two schools, sixty pupils"], ["June", "Review", "Fix what got in the way"], ["September", "Launch", "Open to every school"], ["December", "Report", "Share what we learned"]];
      steps.forEach(([month, title, detail], i) => {
        const x = 110 + i * 440;
        s.circle(x + 26, 584, 26, i === 0 ? "accent" : "primary", { name: `Milestone ${i + 1}` });
        s.text(month, x, 470, 380, { size: 36, color: "primary" });
        s.stack(x, 664, 380, [
          [title, { size: 58, font: "heading", weight: "700", color: "primary" }],
          [detail, { size: 34, gap: 12, line: 1.36 }],
        ]);
      });
    },
  },
  {
    id: "slide-comparison", name: "Before and after", tags: ["comparison", "before", "after", "two columns"], theme: stone,
    draw(s) {
      s.box(960, 0, 960, 1080, "primary", { name: "After panel" });
      const sides = [["Before", ["Four tools for one task", "Files named final-final", "Answers took two days"], "primary", "text", 110], ["After", ["One shared workspace", "Every version kept", "Answers within the hour"], "background", "background", 1070]] as const;
      for (const [title, lines, heading, body, x] of sides) {
        s.text(title, x, 120, 740, { size: 132, font: "heading", color: heading });
        lines.forEach((line, i) => {
          s.box(x, 420 + i * 170, 740, 2, "secondary", { name: "Rule" });
          s.text(line, x, 456 + i * 170, 740, { size: 46, color: body });
        });
      }
    },
  },
  {
    id: "slide-thanks", name: "Thank you", tags: ["closing", "thanks", "contact", "end"], theme: clay,
    draw(s) {
      s.image("dunes", 0, 0, 1920, 1080, { focal: { x: 0.6, y: 0.42 } });
      s.text("Thank you", 110, 110, 1200, { size: 220, font: "heading", color: "primary", line: 1 });
      s.text("Questions are very welcome", 118, 386, 900, { size: 46, color: "primary" });
      s.text("hello@yourstudio.example", 110, 930, 900, { size: 42, weight: "700", color: "primary" });
      s.logo(1714, 884, 96);
    },
  },
];
for (const slide of slides) slide.size = { width: 1920, height: 1080 };
