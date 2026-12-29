// The small script behind the website's pages. The pages work without it: it only adds filters and suggestions.
import "@fontsource-variable/dm-sans";
import "./site.css";
import { industries, levels } from "../cvInfo.ts";
import type { Industry, Level } from "../cvInfo.ts";
import { country, countryOf, readStart, startLink, suggest } from "../cvStart.ts";
import type { Choice } from "../cvStart.ts";

const find = <T extends HTMLElement>(selector: string, inside: ParentNode = document) => inside.querySelector<T>(selector);
const all = <T extends HTMLElement>(selector: string, inside: ParentNode = document) => [...inside.querySelectorAll<T>(selector)];

const saved = find("[data-saved]");
try { if (saved && localStorage.getItem("framelab-project-v2")) saved.hidden = false; } catch { /* Storage can be turned off. */ }

// Landing page: the same words in another template.
const looks = find(".looks"), same = find<HTMLImageElement>("#same");
if (looks && same) {
  looks.hidden = false;
  for (const button of all("button", looks)) button.addEventListener("click", () => {
    for (const other of all("button", looks)) other.setAttribute("aria-pressed", String(other === button));
    same.src = `/templates/same/${button.dataset.look}.webp`;
    same.alt = `The same CV in the ${button.textContent!.trim()} template`;
  });
}

const fields = (box: HTMLElement) => ({
  select: (name: string) => find<HTMLSelectElement>(`select[name="${name}"]`, box)!,
  input: (name: string) => find<HTMLInputElement>(`input[name="${name}"]`, box)!,
});
const known = (value: string | null, options: readonly string[]) => value && options.includes(value) ? value : "";
/** Keep the choices in the address, so going back or sharing a link keeps them. */
const remember = (values: Record<string, string>) => {
  const query = new URLSearchParams(Object.entries(values).filter(([, value]) => value)).toString();
  history.replaceState(null, "", `${location.pathname}${query ? `?${query}` : ""}`);
};
const given = new URLSearchParams(location.search);

// Links elsewhere on the website use the paper of the person's country, when the browser tells it.
const home = country(countryOf(navigator.language));
if (home) for (const link of all<HTMLAnchorElement>('main a[href*="new=cv"]')) {
  const start = readStart(new URL(link.href).search);
  if (start?.kind === "cv") link.href = startLink({ ...start, letterPaper: !!home.letter });
}

const answers = find("#answers");
if (answers) {
  const { select } = fields(answers), list = find("#suggestions")!, advice = find("#advice")!, cards = all(".card", list);
  const choices = cards.map(({ dataset }): Choice => ({ id: dataset.id!, industry: dataset.industry as Industry, level: dataset.level as Level, ats: dataset.ats === "true", photo: dataset.photo === "true" }));
  select("industry").value = known(given.get("industry"), industries);
  select("level").value = known(given.get("level"), levels);
  select("country").value = given.has("country") ? country(given.get("country"))?.code ?? "" : countryOf(navigator.language) ?? "";
  select("language").value = known(given.get("language"), ["ar"]);
  // The example is the default: people pick a template for how it looks, filled in.
  if (given.get("words") === "empty") find<HTMLInputElement>('input[value="empty"]', answers)!.checked = true;
  const show = () => {
    const [industry, level, code] = ["industry", "level", "country"].map((name) => select(name).value), place = country(code);
    const arabic = select("language").value === "ar", example = find<HTMLInputElement>('input[value="example"]', answers)!.checked, best = suggest(choices, { industry, level, country: code });
    for (const card of cards) card.hidden = true;
    for (const { id, reasons } of best) {
      const card = cards.find(({ dataset }) => dataset.id === id)!;
      find<HTMLAnchorElement>("a", card)!.href = startLink({ kind: "cv", template: id, letterPaper: !!place?.letter, example, ...(arabic ? { arabic } : {}) });
      find(".use", card)!.textContent = example ? "Start from this example" : "Use this template";
      find(".why", card)!.textContent = reasons.join(". ");
      card.hidden = false;
      list.append(card);
    }
    advice.textContent = !place ? "" : `${place.name}: your CV will be on ${place.letter ? "US Letter" : "A4"} paper${place.photo === "avoid" ? ", with no photo, as is usual there" : place.photo === "usual" ? ". Many employers there expect a photo" : ""}.`;
    return { industry, level, country: code, words: example ? "example" : "empty", language: arabic ? "ar" : "" };
  };
  answers.addEventListener("change", () => remember(show()));
  show();
}

const filters = find("#filters");
if (filters) {
  const { select, input } = fields(filters), cards = all("#gallery .card");
  select("industry").value = known(given.get("industry"), industries);
  select("level").value = known(given.get("level"), levels);
  input("ats").checked = given.get("ats") === "1";
  const show = () => {
    const industry = select("industry").value, level = select("level").value, ats = input("ats").checked;
    let count = 0;
    for (const card of cards) {
      const { dataset } = card;
      card.hidden = !((!industry || dataset.industry === industry) && (!level || dataset.level === level) && (!ats || dataset.ats === "true"));
      if (!card.hidden) count++;
    }
    find("#count")!.textContent = `${count} ${count === 1 ? "template" : "templates"}`;
    find("#none")!.hidden = count > 0;
    return { industry, level, ats: ats ? "1" : "" };
  };
  filters.addEventListener("change", () => remember(show()));
  find("#clear")!.addEventListener("click", () => {
    select("industry").value = select("level").value = "";
    input("ats").checked = false;
    remember(show());
    select("industry").focus();
  });
  show();
}
