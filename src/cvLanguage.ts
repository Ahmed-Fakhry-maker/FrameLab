// The words FrameLab itself writes in a CV or letter, such as section titles and months, in each
// language a CV can be in. This is separate from the language of the editor. No browser code.
import type { SectionKind } from "./cv.ts";

export type CvLanguage = "en" | "ar";
export type CvWords = {
  /** Its own name, for the list of languages. */
  name: string;
  /** Written from right to left. */
  rtl?: true;
  titles: Record<SectionKind, string>;
  contact: string; present: string; months: string[]; comma: string;
  page: (number: number, count: number) => string;
  letter: {
    /** Greetings with and without the name of the person who will read it. */
    dear: (name: string) => string; dearTeam: string;
    /** How a letter ends when the reader is named, when not, and on US Letter paper. */
    named: string; unnamed: string; us: string;
  };
};
export const cvLanguages: Record<CvLanguage, CvWords> = {
  en: {
    name: "English",
    titles: {
      profile: "Profile", experience: "Experience", education: "Education", skills: "Skills", languages: "Languages",
      certificates: "Certificates", projects: "Projects", publications: "Publications", volunteering: "Volunteering",
      awards: "Awards", custom: "More",
    },
    contact: "Contact", present: "Present", comma: ", ",
    months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
    page: (number, count) => `Page ${number} of ${count}`,
    letter: { dear: (name) => `Dear ${name},`, dearTeam: "Dear hiring team,", named: "Yours sincerely,", unnamed: "Yours faithfully,", us: "Sincerely," },
  },
  ar: {
    name: "العربية", rtl: true,
    titles: {
      profile: "نبذة شخصية", experience: "الخبرة العملية", education: "التعليم", skills: "المهارات", languages: "اللغات",
      certificates: "الشهادات", projects: "المشاريع", publications: "المنشورات", volunteering: "العمل التطوعي",
      awards: "الجوائز", custom: "معلومات إضافية",
    },
    contact: "معلومات الاتصال", present: "حتى الآن", comma: "، ",
    months: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
    page: (number, count) => `صفحة ${number} من ${count}`,
    letter: { dear: (name) => `السيد/السيدة ${name}،`, dearTeam: "السادة فريق التوظيف،", named: "وتفضلوا بقبول فائق الاحترام،", unnamed: "وتفضلوا بقبول فائق الاحترام،", us: "وتفضلوا بقبول فائق الاحترام،" },
  },
};
export const cvLanguageCodes = Object.keys(cvLanguages) as CvLanguage[];
/** The words for a CV. English unless it says otherwise. */
export const wordsOf = ({ language }: { language?: CvLanguage }) => cvLanguages[language ?? "en"];
