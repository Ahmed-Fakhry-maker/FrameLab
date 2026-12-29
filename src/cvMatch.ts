// Compares a job advert with a CV: which of the advert's key words the CV already has. It runs on this
// device, and only ever shows what the advert says. Whether a word is true is for the person to decide.
import { bodyText, shownSections } from "./cv.ts";
import type { Cv } from "./cv.ts";

export type KeyWord = { text: string; /** How often the advert says it. */ count: number; found: boolean };

const common = new Set(`a about above across after again all also although always am an and any anyone are area areas around as at be because been before being below best better between both but by
can come could day days do does doing don't down during each either else etc even ever every everyone few find first for from full further get give go going good great had has have having he help her here him his how however
i if in into is it its it's itself just keep know last least less let like little long look looking lot made make making many may me might month months more most much must my need needs never new next no not now of off offer offers
on once one only or other others our out over own part people per please plus put rather re really right role roles same see she should so some someone something such take team teams than that the their them then there these they thing things this those through time times to today together too
two three four five six seven eight nine ten under until up upon us use used using very via want was way we week weeks well were what when where which while who whom whose why will with within without work worked working works world would year years yes you your you'll you're yourself we're we'll i'm they're
ability able apply applicant applicants application applications applying advert background based benefit benefits bonus business candidate candidates career careers challenge closing collaborate comfortable company competitive contact contract culture current currently date deliver demonstrable description desirable develop
duties dynamic employee employees employer enjoy ensure ensuring environment equal essential excellent exciting experience experienced fast flexible friendly fun growing growth hear high highly holiday hour hours hybrid ideal ideally immediate include included includes including individual interested interview job jobs join key knowledge level
location maintain motivated offered office opportunities opportunity package passion passionate pay pension permanent person position possess preferred previous proactive proven provide provided providing qualifications qualities range related relevant remote report reporting required requirement requirements responsibilities responsibility responsible salary skill skilled skills
someone start strong success successful suitable support supporting talented training understanding useful variety vacancy various we've wide willing worker written
في من على إلى عن مع أن أو هو هي التي الذي هذا هذه ذلك كل بعد قبل خلال حول لدى لديك لدينا نحن أنت أنتم كما قد يكون تكون العمل الوظيفة شركة الشركة فريق خبرة سنوات مهارات المهارات القدرة المتطلبات المسؤوليات`.split(/\s+/));

/** Words with their endings taken off, so "managing" and "manager" meet "managed". Rough, and only used to compare. */
export function stem(word: string) {
  const plain = word.toLowerCase().replace(/[’']s$/, "").replace(/^ال(?=\p{L}{3})/u, "");
  if (plain.length < 5 || !/^[a-z-]+$/.test(plain)) return plain;
  const root = plain.replace(/(?:isations?|izations?|ising|izing|ised|ized|ises|izes|ise|ize)$/, "iz").replace(/ies$/, "y").replace(/(?:ments?|ations?|ers?|ors?|ing|ed|es|s|e)$/, "");
  return root.length < 3 ? plain : root.replace(/([^aeiouls])\1$/, "$1").replace(/i$/, "y");
}
const token = /[\p{L}\p{N}][\p{L}\p{N}+#./&’'-]*[\p{L}\p{N}+#]|[\p{L}\p{N}]/gu;
const clean = (word: string) => word.replace(/[.'’/&-]+$/, "");
const tokens = (text: string) => [...text.matchAll(token)].flatMap(([word]) => /^\p{L}+(?:\/\p{Ll}+)+$/u.test(word) ? word.split("/") : [clean(word)]).filter(Boolean);
const isCommon = (word: string) => common.has(word.toLowerCase().replace(/’/g, "'")) || (word.length < 2 && !/^[CR]$/.test(word)) || /^[\d.,/-]+$/.test(word);

/** Everything a CV says in the parts that are shown. */
export function cvWordsOf(cv: Cv) {
  return [cv.person.headline, ...shownSections(cv).flatMap(({ title, text, entries }) => [title, bodyText(text),
    ...(entries ?? []).flatMap((entry) => [entry.title, entry.place, entry.level, ...(entry.tags ?? []), bodyText(entry.text)])])].filter(Boolean).join("\n");
}

/** The advert's key words, the ones it leans on most first. Words side by side, such as "project management", count as one. */
export function keyWords(advert: string, cv: Cv, most = 24): KeyWord[] {
  const own = tokens(cvWordsOf(cv)).map(stem), known = new Set(own), pairs = new Set(own.slice(1).map((word, index) => `${own[index]} ${word}`));
  type Seen = { forms: Map<string, number>; count: number; weight: number; first: number; stems: string[] };
  const seen = new Map<string, Seen>();
  let place = 0;
  const add = (words: string[], weight: number) => {
    const stems = words.map(stem), key = stems.join(" "), text = words.join(" "), item = seen.get(key) ?? { forms: new Map(), count: 0, weight: 0, first: place++, stems };
    item.count++;
    item.weight += weight;
    item.forms.set(text, (item.forms.get(text) ?? 0) + 1);
    seen.set(key, item);
  };
  for (const line of advert.split(/\r?\n|(?<=[.!?;:])\s+|[,()•●▪|]+/)) {
    const words = tokens(line);
    // A list item usually names a requirement, and a short one is nothing else.
    const listed = words.length <= 4 ? 1.5 : 1;
    words.forEach((word, index) => {
      if (isCommon(word)) return;
      // Names of tools and qualifications keep their capitals in the middle of a sentence.
      const special = /[+#\d]/.test(word) || /^\p{Lu}{2,}s?$/u.test(word) || /\p{Ll}\p{Lu}/u.test(word) || (index > 0 && /^\p{Lu}/u.test(word));
      add([word], listed + (special ? 1.5 : 0));
      const next = words[index + 1];
      if (next && !isCommon(next)) add([word, next], listed + (special ? 1 : 0));
    });
  }
  const items = [...seen.values()];
  // A pair that keeps coming back says more than its words do alone.
  const strong = items.filter(({ stems, count, weight }) => stems.length > 1 && (count > 1 || weight >= 2.5));
  const covered = (word: string) => strong.filter(({ stems }) => stems.includes(word)).reduce((sum, { count }) => sum + count, 0);
  const kept = [...strong, ...items.filter(({ stems, count, weight }) => stems.length === 1 && count > covered(stems[0]) && (count > 1 || weight >= 1.5))];
  return kept.sort((a, b) => b.weight - a.weight || a.first - b.first).slice(0, most).map(({ forms, count, stems }) => ({
    text: [...forms].sort((a, b) => b[1] - a[1])[0][0], count,
    found: stems.length === 1 ? known.has(stems[0]) : pairs.has(stems.join(" ")),
  }));
}
