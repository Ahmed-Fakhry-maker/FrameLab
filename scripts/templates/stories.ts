import type { Definition } from "./dsl.ts";
import { blush, clay, cobalt, forest, ink, lemon, neon, sky, teal } from "./themes.ts";

// Vertical 9:16 stories. The top and bottom 14% stay free of small text.
export const stories: Definition[] = [
  {
    id: "story-golden-hour", name: "Golden hour", tags: ["travel", "sunset", "photo", "quote"], theme: clay,
    draw(s) {
      s.image("dunes", 0, 0, 1080, 1920, { focal: { x: 0.64, y: 0.35 }, name: "Desert dunes" });
      s.text("Slow down.\nIt is golden\nhour.", 84, 290, 900, { size: 158, font: "heading", color: "primary", line: 0.96, spacing: -15 });
      s.stack(84, 1620, 640, [
        ["A five-day walk through the southern dunes", { size: 44, color: "background", line: 1.2 }],
        ["Read the journal", { size: 32, weight: "700", color: "accent", gap: 26 }],
      ], "bottom");
    },
  },
  {
    id: "story-drop", name: "New drop", tags: ["fashion", "launch", "shop", "new", "bold"], theme: neon,
    draw(s) {
      s.image("aurora", 0, 0, 1080, 1920, { name: "Color glow" });
      s.text("NEW\nDROP", 60, 300, 960, { size: 372, font: "heading", weight: "700", color: "primary", line: 0.82, spacing: -60 });
      s.box(72, 1130, 936, 390, "background", { round: 36, opacity: 0.86, name: "Details panel" });
      s.stack(128, 1190, 824, [
        ["The Orbit jacket", { size: 66, weight: "700", color: "primary", font: "heading" }],
        ["Reflective shell, recycled lining, four colors. Two hundred made.", { size: 36, gap: 14, line: 1.3 }],
      ]);
      s.text("Thursday, 9 am", 128, 1432, 824, { size: 40, weight: "700", color: "accent" });
    },
  },
  {
    id: "story-workshop", name: "Pottery workshop", tags: ["class", "workshop", "craft", "event"], theme: clay,
    draw(s) {
      s.image("still-life", 120, 270, 840, 900, { arch: true, name: "Arched picture", focal: { x: 0.5, y: 0.55 } });
      s.stack(90, 1226, 900, [
        ["First pot,\nfirst try", { size: 118, font: "heading", color: "primary", line: 1 }],
        ["A relaxed evening at the wheel. Clay, glaze, and tea included.", { size: 38, gap: 22, line: 1.3, width: 780 }],
        ["Wednesdays, 7 pm", { size: 40, weight: "700", color: "primary", gap: 34 }],
      ], "top", "center");
    },
  },
  {
    id: "story-poll", name: "This or that", tags: ["poll", "question", "interactive", "fun"], theme: cobalt,
    draw(s) {
      s.box(0, 0, 1080, 960, "primary", { name: "Top half" });
      s.box(0, 960, 1080, 960, "accent", { name: "Bottom half" });
      s.text("Early\nbird", 84, 340, 900, { size: 250, font: "heading", weight: "700", color: "background", line: 0.9, spacing: -50 });
      s.text("Night\nowl", 84, 1150, 912, { size: 250, font: "heading", weight: "700", color: "text", line: 0.9, spacing: -50, align: "right" });
      s.circle(540, 960, 110, "background", { name: "Middle circle" });
      s.text("or", 430, 910, 220, { size: 78, font: "heading", weight: "700", align: "center", color: "text" });
      s.text("Tap your side", 90, 270, 600, { size: 38, color: "background" });
    },
  },
  {
    id: "story-menu", name: "Today at the cafe", tags: ["menu", "cafe", "food", "restaurant"], theme: forest,
    draw(s) {
      s.fill("primary");
      s.logo(476, 270, 128, { light: true });
      s.text("Today", 90, 440, 900, { size: 190, font: "heading", align: "center", color: "background", line: 1 });
      const dishes = [["Leek and potato soup", "6"], ["Roast squash, sage, feta", "11"], ["Mushrooms on toast", "9"], ["Pear and almond cake", "5"]];
      dishes.forEach(([dish, price], i) => {
        const y = 762 + i * 172;
        s.text(dish, 110, y, 700, { size: 50, color: "background", name: dish });
        s.text(price, 820, y, 150, { size: 50, weight: "700", color: "secondary", align: "right", name: `Price ${i + 1}` });
        s.box(110, y + 104, 860, 2, "secondary", { opacity: 0.6, name: "Rule" });
      });
      s.text("Served from noon until it runs out", 110, 1500, 860, { size: 36, align: "center", color: "background" });
    },
  },
  {
    id: "story-sale", name: "Flash sale", tags: ["sale", "discount", "shop", "offer", "bold"], theme: lemon,
    draw(s) {
      s.box(0, 0, 1080, 300, "primary", { name: "Top band" });
      s.box(0, 1620, 1080, 300, "primary", { name: "Bottom band" });
      s.text("TODAY", 40, 300, 1000, { size: 380, font: "heading", line: 0.9, color: "primary", align: "center" });
      s.text("ONLY", 40, 724, 1000, { size: 470, font: "heading", line: 0.9, color: "accent", align: "center" });
      s.stack(120, 1420, 840, [
        ["25% off every pair of boots", { size: 64, weight: "700", line: 1.1 }],
        ["Use code PUDDLE at checkout", { size: 40, gap: 22 }],
      ], "middle", "center");
    },
  },
  {
    id: "story-interview", name: "Meet the maker", tags: ["interview", "people", "portrait", "team"], theme: teal,
    draw(s) {
      s.image("portrait-amber", 0, 0, 1080, 1180, { focal: { x: 0.5, y: 0.45 } });
      s.path("M0 120C260 -40 560 190 1080 20L1080 900L0 900Z", 0, 1060, "background", { name: "Wave panel" });
      s.stack(84, 1270, 912, [
        ["Meet Imani", { size: 150, font: "heading", color: "primary", line: 1 }],
        ["She builds guitars from fallen trees. We asked her what wood sounds like.", { size: 42, gap: 16, line: 1.3 }],
      ]);
    },
  },
  {
    id: "story-countdown", name: "Days to go", tags: ["countdown", "event", "launch", "date"], theme: ink,
    draw(s) {
      s.fill("accent");
      s.text("DAYS TO GO", 84, 290, 912, { size: 60, font: "heading", weight: "700", color: "primary", spacing: 40 });
      s.text("05", 40, 400, 1000, { size: 820, font: "heading", weight: "700", color: "primary", line: 0.86, spacing: -80, align: "center" });
      s.box(84, 1270, 912, 6, "primary", { name: "Rule" });
      s.stack(84, 1320, 912, [
        ["Open studio weekend", { size: 84, font: "heading", weight: "700", color: "primary", line: 1, spacing: -25 }],
        ["Saturday and Sunday, 11 to 5. Come and see how it is made.", { size: 38, color: "primary", gap: 22, line: 1.3 }],
      ]);
    },
  },
  {
    id: "story-selfcare", name: "Sunday reset", tags: ["wellness", "list", "checklist", "calm"], theme: blush,
    draw(s) {
      s.circle(1010, 250, 380, "secondary", { name: "Soft circle" });
      s.text("Sunday\nreset", 88, 300, 860, { size: 208, font: "heading", color: "primary", line: 0.92, spacing: -25 });
      ["Open every window", "Change the sheets", "Call someone you miss", "Cook for two days", "Bed before eleven"].forEach((item, i) => {
        const y = 856 + i * 138;
        s.circle(122, y + 32, 34, null, { stroke: "accent", strokeWidth: 4, name: `Check ${i + 1}` });
        s.text(item, 196, y, 780, { size: 52 });
      });
      s.text("Save this for the weekend", 88, 1610, 900, { size: 34, weight: "700", color: "primary" });
    },
  },
  {
    id: "story-travel", name: "Trail notes", tags: ["travel", "mountains", "hiking", "outdoors", "guide"], theme: sky,
    draw(s) {
      s.image("mountains", 0, 0, 1080, 1920, { focal: { x: 0.36, y: 0.6 } });
      s.stack(84, 290, 912, [
        ["TRAIL NOTES", { size: 34, weight: "700", color: "primary", spacing: 180 }],
        ["Above the cloud line", { size: 136, font: "heading", weight: "700", color: "primary", line: 0.98, spacing: -35, gap: 22 }],
      ]);
      const facts = [["14 km", "distance"], ["860 m", "climb"], ["6 h", "walking"]];
      facts.forEach(([value, label], i) => s.stack(84 + i * 312, 1430, 290, [
        [value, { size: 78, font: "heading", weight: "700", color: "background" }],
        [label, { size: 34, color: "background", gap: 2 }],
      ]));
    },
  },
];
for (const story of stories) story.size = { width: 1080, height: 1920 };
