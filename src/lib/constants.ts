export const SEARCH_INTERVALS = [
  { label: "3 horas", value: 3 },
  { label: "6 horas", value: 6 },
  { label: "9 horas", value: 9 },
  { label: "12 horas", value: 12 },
];

export const JOB_SOURCES = {
  GUPY: "Gupy",
  ADZUNA: "Adzuna",
  OPENAI: "OpenAI Web Search",
  JSEARCH: "JSearch",
} as const;

export type JobSourceKey = keyof typeof JOB_SOURCES;

export const ALL_SOURCE_KEYS = Object.keys(JOB_SOURCES) as JobSourceKey[];

/** Parses the saved source list, migrating removed sources (Jooble → Gupy + Adzuna). */
export function parseEnabledSources(saved: string): JobSourceKey[] {
  if (!saved) return [];
  const keys = saved.split(",").flatMap((k) => (k === "JOOBLE" ? ["GUPY", "ADZUNA"] : [k]));
  return [...new Set(keys)].filter((k): k is JobSourceKey => k in JOB_SOURCES);
}

export const CHECK_INTERVAL_MS = 5 * 60 * 1000;

export const DEFAULT_CONFIG_ID = "default";
