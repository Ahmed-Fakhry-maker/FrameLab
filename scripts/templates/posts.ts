import type { Definition } from "./dsl.ts";
import { berry, blush, clay, cobalt, coral, forest, ink, lemon, night, sky } from "./themes.ts";

// Square and 4:5 feed posts.
export const posts: Definition[] = [
  {
    id: "post-grow", name: "Room to grow", tags: ["plants", "quote", "calm", "photo", "nature"], theme: forest,
    size: { width: 1080, height: 1350 },
    draw(s) {
      s.image("botanical", 0, 560, 1080, 700, { blend: "multiply", focal: { x: 0.5, y: 0.55 } });
      s.text("THE BOTANICAL EDIT", 80, 84, 620, { size: 22, spacing: 220 });
      s.text("Room\nto grow.", 74, 150, 920, { size: 188, font: "heading", color: "primary", line: 0.94, spacing: -30 });
      s.box(0, 1246, 1080, 104, "primary");
      s.text("ROOTED IN THE EVERYDAY", 80, 1285, 620, { size: 21, spacing: 170, color: "background" });
      s.logo(932, 1264, 68, { light: true });
    },
  },
  {
    id: "post-quote", name: "Big quote", tags: ["quote", "testimonial", "words", "minimal"], theme: coral,
    size: { width: 1080, height: 1080 },
    draw(s) {
      s.fill("secondary");
      s.circle(1010, 60, 300, "primary", { name: "Corner circle" });
      s.text("“", 64, 44, 300, { size: 300, font: "DM Serif Display", color: "primary", line: 1 });
      s.stack(80, 392, 900, [
        ["Make the thing you keep wishing existed.", { size: 96, weight: "700", font: "heading", line: 1.02, spacing: -30 }],
        [`Nadia Osei, ceramicist`, { size: 30, gap: 44 }],
      ]);
      s.logo(80, 928, 72);
      s.text("Studio notes, no. 12", 560, 950, 440, { size: 26, align: "right" });
    },
  },
  {
    id: "post-sale", name: "Weekend sale", tags: ["sale", "shop", "discount", "offer", "retail"], theme: lemon,
    size: { width: 1080, height: 1080 },
    draw(s) {
      s.burst(770, 740, 312, 20, 0.86, "accent", { name: "Offer burst" });
      s.text("WEEKEND", 64, 30, 960, { size: 310, font: "heading", line: 1, color: "primary" });
      s.text("SALE", 64, 376, 420, { size: 250, font: "heading", line: 1, color: "primary" });
      s.stack(560, 746, 420, [
        ["UP TO", { size: 46, font: "heading", color: "background" }],
        ["40%", { size: 190, font: "heading", color: "background", line: 0.9, gap: 2 }],
        ["OFF", { size: 60, font: "heading", color: "background", gap: 0 }],
      ], "middle", "center");
      s.stack(68, 1012, 360, [
        ["Everything on the shop floor, Saturday and Sunday only.", { size: 34, weight: "700", line: 1.2 }],
        ["Open 10 to 6", { size: 30, gap: 14 }],
      ], "bottom");
    },
  },
  {
    id: "post-launch", name: "Product launch", tags: ["launch", "product", "new", "announcement", "tech"], theme: cobalt,
    size: { width: 1080, height: 1350 },
    draw(s) {
      s.image("ribbons", 0, 0, 1080, 800, { focal: { x: 0.62, y: 0.5 } });
      s.box(72, 72, 190, 62, "background", { round: 31, name: "Label" });
      s.text("NEW", 72, 88, 190, { size: 26, weight: "700", align: "center", color: "primary", spacing: 120 });
      s.stack(72, 870, 936, [
        ["Say hello to a quieter inbox", { size: 104, weight: "700", font: "heading", color: "primary", line: 0.98, spacing: -35 }],
        ["One calm list, sorted by what matters today.", { size: 36, gap: 26 }],
      ]);
      s.logo(72, 1226, 60);
      s.text("Available now", 620, 1238, 388, { size: 30, weight: "700", align: "right", color: "primary" });
    },
  },
  {
    id: "post-recipe", name: "Recipe card", tags: ["food", "recipe", "citrus", "kitchen", "summer"], theme: clay,
    size: { width: 1080, height: 1350 },
    draw(s) {
      s.image("citrus", 0, 0, 1080, 660, { focal: { x: 0.5, y: 0.4 } });
      s.box(60, 560, 960, 730, "background", { round: 28, name: "Recipe panel" });
      s.stack(120, 612, 840, [
        ["Citrus and mint cooler", { size: 88, font: "heading", color: "primary", line: 1 }],
        ["Serves four. Ready in ten minutes.", { size: 30, gap: 14 }],
        { rule: 120, gap: 30, weight: 5 },
      ]);
      s.stack(120, 916, 400, [
        ["You need", { size: 34, weight: "700", color: "primary" }],
        ["2 oranges\n1 grapefruit\n3 limes\nA handful of mint\nSoda water", { size: 30, gap: 12, line: 1.36 }],
      ]);
      s.stack(560, 916, 400, [
        ["Then", { size: 34, weight: "700", color: "primary" }],
        ["Juice most of the fruit, slice the rest, and stir with mint over plenty of ice. Top with soda.", { size: 30, gap: 12, line: 1.36 }],
      ]);
    },
  },
  {
    id: "post-hiring", name: "We are hiring", tags: ["jobs", "hiring", "team", "career", "work"], theme: sky,
    size: { width: 1080, height: 1080 },
    draw(s) {
      s.fill("primary");
      s.image("portrait-amber", 560, 190, 520, 890, { focal: { x: 0.5, y: 0.5 } });
      s.box(560, 0, 520, 190, "accent");
      s.text("JOIN US", 600, 66, 440, { size: 52, font: "heading", weight: "700", color: "primary", spacing: 60 });
      s.stack(64, 84, 470, [
        ["We need a kind, curious editor", { size: 78, font: "heading", weight: "700", color: "background", line: 1.02, spacing: -20 }],
        ["Four days a week, from anywhere. Help us tell better stories.", { size: 30, color: "background", gap: 34, line: 1.36 }],
      ]);
      s.box(64, 900, 420, 92, "background", { round: 46, name: "Button" });
      s.text("Apply by 30 June", 64, 926, 420, { size: 32, weight: "700", align: "center", color: "primary" });
    },
  },
  {
    id: "post-tips", name: "Three quick tips", tags: ["tips", "list", "how to", "education", "steps"], theme: berry,
    size: { width: 1080, height: 1350 },
    draw(s) {
      s.text("3 WAYS TO\nREST WELL", 72, 70, 940, { size: 184, font: "heading", weight: "700", color: "primary", line: 0.92, spacing: -10 });
      const tips = [
        ["Dim the lights early", "Lower lamps an hour before bed to help your body slow down."],
        ["Park your phone", "Charge it in another room and let an alarm clock do the waking."],
        ["Keep one ritual", "Tea, a page, a stretch. The same small thing every night."],
      ];
      tips.forEach(([title, detail], i) => {
        const y = 590 + i * 238;
        s.circle(140, y + 72, 68, i === 1 ? "accent" : "secondary", { name: `Step ${i + 1}` });
        s.text(String(i + 1), 72, y + 26, 136, { size: 80, font: "heading", weight: "700", align: "center", color: "text", name: `Number ${i + 1}` });
        s.stack(250, y, 750, [
          [title, { size: 46, weight: "700" }],
          [detail, { size: 31, gap: 10, line: 1.32 }],
        ]);
      });
    },
  },
  {
    id: "post-event", name: "Night market", tags: ["event", "market", "city", "night", "community"], theme: night,
    size: { width: 1080, height: 1350 },
    draw(s) {
      s.image("skyline", 0, 0, 1080, 1350, { focal: { x: 0.6, y: 0.4 }, name: "City at night" });
      s.box(0, 840, 1080, 510, "background", { opacity: 0.9, name: "Caption panel" });
      s.stack(72, 894, 936, [
        ["Night market", { size: 136, font: "heading", weight: "700", color: "primary", line: 0.95, spacing: -45 }],
        ["Forty stalls, two stages, one long table.", { size: 36, gap: 18 }],
      ]);
      s.box(72, 1170, 936, 3, "accent", { name: "Rule" });
      s.text("Friday 18 July, 6 pm", 72, 1216, 520, { size: 34, weight: "700", color: "accent" });
      s.text("Harbour Yard", 620, 1216, 388, { size: 34, align: "right" });
    },
  },
  {
    id: "post-review", name: "Customer review", tags: ["review", "testimonial", "customer", "stars"], theme: blush,
    size: { width: 1080, height: 1080 },
    async draw(s) {
      s.arch(140, 96, 800, 984, "secondary", { name: "Arch backdrop" });
      for (let i = 0; i < 5; i++) s.burst(400 + i * 70, 268, 30, 5, 0.46, "accent", { name: `Star ${i + 1}` });
      s.stack(230, 340, 620, [
        ["The softest linen I own, and it only gets better.", { size: 70, font: "heading", color: "primary", line: 1.1 }],
        ["Bought in oat, then again in moss.", { size: 30, gap: 30 }],
      ], "top", "center");
      s.image("portrait-sage", 470, 800, 140, 140, { circle: true, name: "Reviewer portrait", focal: { x: 0.5, y: 0.42 } });
      s.text("Tomas R.", 340, 966, 400, { size: 30, weight: "700", align: "center" });
    },
  },
  {
    id: "post-count", name: "By the numbers", tags: ["statistics", "numbers", "report", "impact", "data"], theme: ink,
    size: { width: 1080, height: 1080 },
    draw(s) {
      s.fill("primary");
      s.text("Our year in one number", 72, 72, 700, { size: 34, color: "background" });
      s.logo(936, 62, 72, { light: true });
      s.text("1,204", 60, 250, 960, { size: 360, font: "heading", weight: "700", color: "accent", line: 0.9, spacing: -70 });
      s.box(72, 690, 936, 4, "secondary", { name: "Rule" });
      s.stack(72, 742, 800, [
        ["bicycles repaired and back on the road", { size: 62, font: "heading", color: "background", line: 1.08, spacing: -15 }],
        ["Thank you to every volunteer who got their hands dirty.", { size: 30, color: "background", gap: 26 }],
      ]);
    },
  },
];
