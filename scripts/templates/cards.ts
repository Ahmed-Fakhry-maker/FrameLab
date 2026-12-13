import type { Definition } from "./dsl.ts";
import { blush, clay, cobalt, forest, ink, lemon, mono, plum, sky, stone } from "./themes.ts";

// 3.5 × 2 inch business cards at 300 pixels per inch.
export const cards: Definition[] = [
  {
    id: "card-studio", name: "Studio split", tags: ["professional", "creative", "logo", "modern"], theme: forest,
    draw(s) {
      s.box(0, 0, 390, 600, "primary", { name: "Side panel" });
      s.logo(125, 230, 140, { light: true });
      s.stack(456, 70, 530, [
        ["Hana Lindqvist", { size: 62, font: "heading", color: "primary", line: 1.05 }],
        ["Landscape designer", { size: 30, gap: 8 }],
      ]);
      s.text("hana@fernandfield.example\n020 5550 0142\nfernandfield.example", 456, 392, 530, { size: 29, line: 1.5 });
    },
  },
  {
    id: "card-type", name: "Bold name", tags: ["typography", "minimal", "black", "creative"], theme: mono,
    draw(s) {
      s.fill("primary");
      s.text("OMAR\nVEGA", 56, 28, 900, { size: 220, font: "heading", weight: "700", color: "background", line: 0.88, spacing: -10 });
      s.text("Photographer", 60, 506, 420, { size: 32, color: "background" });
      s.text("omarvega.example", 560, 506, 430, { size: 32, color: "background", align: "right" });
    },
  },
  {
    id: "card-arch", name: "Sunlit arches", tags: ["warm", "boutique", "interior", "shapes"], theme: clay,
    draw(s) {
      s.arch(720, 130, 260, 470, "secondary", { name: "Back arch" });
      s.arch(820, 260, 230, 340, "primary", { name: "Front arch" });
      s.circle(800, 130, 70, "accent", { name: "Sun" });
      s.stack(64, 70, 600, [
        ["Casa Norte", { size: 84, font: "heading", color: "primary", line: 1 }],
        ["Interiors and objects", { size: 31, gap: 8 }],
      ]);
      s.stack(64, 540, 600, [
        ["Lucia Ferrer, founder", { size: 31, weight: "700" }],
        ["lucia@casanorte.example", { size: 29, gap: 8 }],
        ["020 5550 0178", { size: 29, gap: 6 }],
      ], "bottom");
    },
  },
  {
    id: "card-tech", name: "Signal", tags: ["tech", "startup", "software", "modern"], theme: cobalt,
    draw(s) {
      s.image("ribbons", 0, 0, 1050, 250, { focal: { x: 0.5, y: 0.62 } });
      s.logo(60, 292, 84);
      s.stack(60, 548, 520, [
        ["Wren Adeyemi", { size: 54, font: "heading", weight: "700", color: "primary", spacing: -20 }],
        ["Lead engineer", { size: 30, gap: 4 }],
      ], "bottom");
      s.text("wren@lowtide.example\n020 5550 0116", 600, 462, 390, { size: 28, line: 1.46, align: "right" });
    },
  },
  {
    id: "card-photo", name: "Full picture", tags: ["photo", "travel", "guide", "outdoors"], theme: sky,
    draw(s) {
      s.image("mountains", 0, 0, 1050, 600, { focal: { x: 0.4, y: 0.6 } });
      s.text("Ridge & Trail", 60, 48, 800, { size: 78, font: "heading", weight: "700", color: "primary", spacing: -25 });
      s.text("Small group walks, all year", 62, 146, 700, { size: 31, color: "primary" });
      s.text("Petra Novak, guide", 60, 488, 450, { size: 31, weight: "700", color: "background" });
      s.text("ridgeandtrail.example", 540, 488, 450, { size: 31, color: "background", align: "right" });
    },
  },
  {
    id: "card-bakery", name: "Corner bakery", tags: ["food", "bakery", "cafe", "friendly"], theme: lemon,
    draw(s) {
      s.box(34, 34, 982, 532, null, { stroke: "primary", strokeWidth: 5, round: 30, name: "Border" });
      s.stack(90, 70, 870, [
        ["CRUMB & CO", { size: 196, font: "heading", color: "primary", line: 0.96 }],
        ["Bread, buns, and birthday cakes", { size: 36, weight: "700", color: "accent", gap: 2 }],
      ], "top", "center");
      s.text("7 Station Road\nOpen from 7 every day", 90, 436, 420, { size: 30, line: 1.36 });
      s.text("020 5550 0193\nhello@crumb.example", 520, 436, 440, { size: 30, line: 1.36, align: "right" });
    },
  },
  {
    id: "card-therapy", name: "Soft focus", tags: ["wellness", "therapy", "calm", "health"], theme: blush,
    draw(s) {
      s.circle(960, 70, 250, "secondary", { name: "Soft circle" });
      s.circle(880, 560, 150, "accent", { opacity: 0.35, name: "Warm circle" });
      s.stack(72, 76, 640, [
        ["Maya Bell", { size: 88, font: "heading", color: "primary", line: 1 }],
        ["Counsellor for people in the middle of things", { size: 32, gap: 14, line: 1.3, width: 480 }],
      ]);
      s.text("020 5550 0127\nmaya@softfocus.example", 72, 448, 560, { size: 30, line: 1.46 });
    },
  },
  {
    id: "card-architect", name: "Plan view", tags: ["architect", "minimal", "professional", "lines"], theme: stone,
    draw(s) {
      s.box(640, 60, 350, 480, null, { stroke: "primary", strokeWidth: 5, name: "Outer wall" });
      s.box(640, 280, 210, 5, "primary", { name: "Wall" });
      s.box(850, 60, 5, 130, "primary", { name: "Wall" });
      s.path("M0 90A90 90 0 0 1 90 0", 850, 190, null, { stroke: "accent", strokeWidth: 3, name: "Door swing" });
      s.box(690, 110, 110, 110, "secondary", { opacity: 0.6, name: "Room" });
      s.stack(60, 60, 540, [
        ["Aldous Grey", { size: 60, font: "heading", color: "primary" }],
        ["Architect", { size: 32, color: "accent", gap: 4 }],
      ]);
      s.text("Studio 5, Wharf Building\nstudio@aldousgrey.example\n020 5550 0165", 60, 398, 540, { size: 28, line: 1.5 });
    },
  },
  {
    id: "card-florist", name: "Stem and vine", tags: ["florist", "flowers", "plants", "elegant"], theme: plum,
    draw(s) {
      s.fill("primary");
      s.image("botanical", 660, 0, 390, 600, { focal: { x: 0.52, y: 0.5 } });
      s.stack(64, 80, 550, [
        ["Stem\n& Vine", { size: 124, font: "heading", color: "background", line: 0.94 }],
        ["Flowers for ordinary days", { size: 31, color: "secondary", gap: 16 }],
      ]);
      s.text("Order by noon, 020 5550 0134\nstemandvine.example", 64, 448, 560, { size: 29, color: "background", line: 1.46 });
    },
  },
  {
    id: "card-coach", name: "Forward", tags: ["coach", "fitness", "sport", "energy", "bold"], theme: ink,
    draw(s) {
      s.fill("accent");
      for (let i = 0; i < 3; i++) s.path("M0 0L130 0L330 240L130 480L0 480L200 240Z", 520 + i * 150, 60, i === 2 ? "background" : "primary", { name: `Chevron ${i + 1}`, opacity: i === 0 ? 0.35 : 1 });
      s.stack(60, 60, 460, [
        ["Dele Cole", { size: 76, font: "heading", weight: "700", color: "primary", spacing: -30, line: 1 }],
        ["Strength coach", { size: 34, color: "primary", gap: 8 }],
      ]);
      s.text("020 5550 0151\ndelecole.example", 60, 446, 440, { size: 31, weight: "700", color: "primary", line: 1.4 });
    },
  },
];
for (const card of cards) card.size = { width: 1050, height: 600 };
