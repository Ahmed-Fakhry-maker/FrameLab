// What a CV or cover letter template is for. The template panel filters by it,
// and scripts/check-templates.mjs holds every template to it.

export const industries = [
  "Business and consulting", "Creative and design", "Education and research", "Engineering", "Finance",
  "Healthcare", "Hospitality", "Legal", "Operations", "Sales and marketing", "Technology",
] as const;
export const levels = ["Student and graduate", "Mid-career", "Senior", "Executive", "Career change"] as const;
export type Industry = (typeof industries)[number];
export type Level = (typeof levels)[number];

export type CvInfo = {
  industry: Industry;
  level: Level;
  /**
   * Applicant tracking systems can read it: one column, no pictures, and
   * section titles they recognise. The template check enforces this.
   */
  ats: boolean;
  /** The matching CV or cover letter. */
  pair: string;
};

/** Categories whose templates carry CvInfo. */
export const cvCategories = ["CVs", "Cover letters"];

/** Section titles that applicant tracking systems recognise, compared without case. */
export const standardHeadings = [
  "Profile", "Summary", "Professional summary", "Experience", "Work experience", "Professional experience",
  "Education", "Skills", "Key skills", "Technical skills", "Languages", "Certificates", "Certifications",
  "Licences and certifications", "Licenses and certifications", "Projects", "Publications", "Volunteering",
  "Awards", "Training", "Memberships", "Achievements", "Board roles",
];
export const isStandardHeading = (title: string) =>
  standardHeadings.some((heading) => heading.toLowerCase() === title.trim().toLowerCase());

/** Words a search can match, such as "ats", "nurse", or "graduate". */
export const cvWords = (info: CvInfo | undefined) =>
  info ? `${info.industry} ${info.level} ${info.ats ? "ats ats-friendly applicant tracking" : ""}` : "";
