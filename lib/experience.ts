// Content for the experience page: roles for the timeline (newest first) and education.

export type Role = {
  slug: string;
  org: string;
  title: string;
  place: string;
  /** "YYYY.MM" */
  from: string;
  /** "YYYY.MM", or left out while ongoing. */
  to?: string;
  /** The one line that types in under the role. */
  summary: string;
};

export const ROLES: Role[] = [
  {
    slug: "refyx-ai",
    org: "REFYX AI",
    title: "Cofounder & Managing Partner",
    place: "Amherst, MA",
    from: "2026.06",
    summary: "A student-led AI advisory and venture incubator. I own its technical direction and advisory practice.",
  },
  {
    slug: "loman-ai",
    org: "Loman AI",
    title: "AI Engineering Intern",
    place: "Austin, TX",
    from: "2026.05",
    to: "2026.08",
    summary: "Measured and improved speech-to-text accuracy for restaurant voice agents.",
  },
  {
    slug: "umass-bionlp",
    org: "UMass BioNLP Lab",
    title: "Undergraduate Researcher",
    place: "Amherst, MA",
    from: "2025.12",
    summary: "Measure, Trace, Repair: LLMs for EHR clinical-lab imputation. Submitted to EMNLP 2026.",
  },
  {
    slug: "mitre",
    org: "MITRE · Open Health Solutions",
    title: "Health Systems Software Engineering Intern",
    place: "Bedford, MA",
    from: "2025.06",
    to: "2025.08",
    summary: "Prototyped LLM-driven patient cohort identification over FHIR data.",
  },
  {
    slug: "massai",
    org: "MassAI Club",
    title: "President",
    place: "Amherst, MA",
    from: "2024.08",
    summary: "Student AI club: hands-on project groups and weekly paper discussions.",
  },
];

export const EDUCATION = {
  school: "UMass Amherst",
  degree: "B.S. Computer Science",
  /** Expected graduation, "YYYY.MM". */
  graduation: "2028.05",
  facts: [
    { label: "honors", value: "Honors College · Dean's List" },
    { label: "awards", value: "John and Abigail Adams Scholarship · Eagle Scout" },
  ],
};

/** A role's dates: "2026.06–now", "2026.05–08" within one year, or "2024.08–2025.05" across years. */
export function range({ from, to }: Pick<Role, "from" | "to">) {
  if (!to) return `${from}–now`;
  if (to.slice(0, 4) === from.slice(0, 4)) return `${from}–${to.slice(5)}`;
  return `${from}–${to}`;
}
