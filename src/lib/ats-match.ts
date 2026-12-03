/**
 * ATS-style keyword matching between a job posting and the candidate profile.
 *
 * Like most ATS tools (Gupy, Greenhouse, Lever...), the score is the share of
 * the job's technical keywords that also appear in the candidate's resume.
 */

type KeywordDef = { name: string; pattern: RegExp };

const kw = (name: string, pattern: string): KeywordDef => ({
  name,
  pattern: new RegExp(`(?<![\\w.#+-])(?:${pattern})(?![\\w#+-])`, "i"),
});

/** Skills present in the resume (CV 2K26). */
export const PROFILE_SKILLS: KeywordDef[] = [
  kw("HTML", "html5?"),
  kw("CSS", "css3?"),
  kw("SASS", "sass|scss"),
  kw("JavaScript", "javascript|js|es6|ecmascript"),
  kw("TypeScript", "typescript|ts"),
  kw("PHP", "php\\s*\\d*"),
  kw("Laravel", "laravel|lumen"),
  kw("Node.js", "node(?:\\.?js)?"),
  kw("REST API", "restful|rest\\s*apis?|apis?\\s+rest(?:ful)?"),
  kw("React", "react(?:\\.?js)?"),
  kw("React Native", "react\\s+native"),
  kw("Vue.js", "vue(?:\\.?js)?"),
  kw("AdonisJS", "adonis(?:\\.?js)?"),
  kw("Prisma", "prisma"),
  kw("WordPress", "wordpress|wp"),
  kw("WooCommerce", "woocommerce"),
  kw("Next.js", "next(?:\\.?js)"),
  kw("jQuery", "jquery"),
  kw("Responsive Design", "responsiv[eo]|responsive\\s+design"),
  kw("UX/UI", "ux|ui|ux/ui|ui/ux"),
  kw("Figma", "figma"),
  kw("Bootstrap", "bootstrap"),
  kw("Tailwind", "tailwind(?:\\s*css)?"),
  kw("Material UI", "material[\\s-]?ui|mui"),
  kw("MySQL", "mysql|mariadb"),
  kw("PostgreSQL", "postgres(?:ql)?"),
  kw("SQL Server", "sql\\s*server|mssql"),
  kw("SQL", "sql"),
  kw("MongoDB", "mongo(?:db)?"),
  kw("Redis", "redis"),
  kw("AWS", "aws|amazon\\s+web\\s+services"),
  kw("Google Cloud", "gcp|google\\s+cloud"),
  kw("Azure", "azure"),
  kw("Docker", "docker"),
  kw("Linux", "linux"),
  kw("CI/CD", "ci/cd|ci\\s*/\\s*cd|continuous\\s+integration|github\\s+actions|gitlab\\s+ci"),
  kw("Jenkins", "jenkins"),
  kw("Nginx", "nginx"),
  kw("Apache", "apache"),
  kw("Cloudflare", "cloudflare"),
  kw("Git", "git|github|gitlab|bitbucket"),
  kw("Jest", "jest"),
  kw("Testing Library", "testing\\s+library"),
  kw("PHPUnit", "phpunit"),
  kw("Pest", "pest(?:php)?"),
  kw("Scrum", "scrum"),
  kw("Kanban", "kanban"),
  kw("Agile", "agile|ágil|ageis|ágeis|metodologias?\\s+ágeis"),
  kw("Jira", "jira"),
  kw("Datadog", "datadog"),
  kw("Sentry", "sentry"),
  kw("Grafana", "grafana"),
  kw("SEO", "seo"),
  kw("AI-assisted Dev", "copilot|cursor|claude\\s+code|ai[\\s-]assisted"),
  kw("Java", "java"),
  kw("Hibernate", "hibernate"),
  kw("CakePHP", "cakephp"),
  kw("GraphQL", "graphql"),
  kw("Cypress", "cypress"),
  kw("CloudWatch", "cloudwatch"),
  kw("Design Systems", "design\\s+systems?"),
  kw("Acessibilidade", "a11y|acessibilidade|accessibility|wcag"),
  kw("Coolify", "coolify"),
  kw("Vercel", "vercel"),
  kw("Traefik", "traefik"),
  kw("Laravel Horizon", "horizon"),
  kw("Sanctum", "sanctum"),
  kw("OpenCart", "opencart"),
  kw("XP", "extreme\\s+programming"),
  kw("Trello", "trello"),
  kw("Google Analytics", "google\\s+analytics|ga4"),
  kw("Hotjar", "hotjar"),
  kw("RD Station", "rd\\s*station"),
  kw("Low-code", "low[\\s-]?code|no[\\s-]?code|bolt"),
  kw("Server Actions", "server\\s+actions"),
  kw("Full Stack", "full[\\s-]?stack"),
  kw("Front-end", "front[\\s-]?end"),
  kw("Back-end", "back[\\s-]?end"),
];

/** Common market skills NOT in the resume — they count against the score. */
const OTHER_SKILLS: KeywordDef[] = [
  kw("Python", "python"),
  kw("Django", "django"),
  kw("Flask", "flask"),
  kw("FastAPI", "fastapi"),
  kw("Go", "golang"),
  kw("Ruby", "ruby|rails"),
  kw("C#", "c#|\\.net|dotnet|asp\\.net"),
  kw("Kotlin", "kotlin"),
  kw("Swift", "swift"),
  kw("Flutter", "flutter|dart"),
  kw("Angular", "angular(?:js)?"),
  kw("Svelte", "svelte"),
  kw("Spring", "spring(?:\\s*boot)?"),
  kw("Kubernetes", "kubernetes|k8s"),
  kw("Terraform", "terraform"),
  kw("Kafka", "kafka"),
  kw("RabbitMQ", "rabbitmq"),
  kw("NestJS", "nest(?:\\.?js)"),
  kw("Elasticsearch", "elasticsearch|elastic"),
  kw("Oracle DB", "oracle\\s+db|pl/sql"),
  kw("Salesforce", "salesforce|apex"),
  kw("SAP", "sap|abap"),
  kw("Magento", "magento"),
  kw("Shopify", "shopify"),
  kw("VTEX", "vtex"),
  kw("Playwright", "playwright"),
  kw("Microservices", "micro[\\s-]?servi[cç]os|microservices"),
  kw("Machine Learning", "machine\\s+learning|ml|llm|pytorch|tensorflow"),
];

export const MIN_MATCH_SCORE = 50;
const TITLE_WEIGHT = 3;
/** Minimum number of resume technologies the posting must mention. */
export const MIN_MATCHED_SKILLS = 2;

export interface MatchResult {
  score: number | null; // 0-100, null when the posting has no detectable keywords
  matched: string[];
  missing: string[];
}

const GENERIC_NAMES = ["Full Stack", "Front-end", "Back-end", "Agile", "Git", "SQL", "UX/UI"];
const GENERIC = new Set(GENERIC_NAMES);

/** Stacks the user can toggle in Settings (generic terms are always on). */
export const SELECTABLE_STACKS = PROFILE_SKILLS.map((s) => s.name).filter((n) => !GENERIC_NAMES.includes(n));

/** Default stacks turned off — they count against the job, like a skill not in the resume. */
export const DEFAULT_EXCLUDED_STACKS = ["Java", "Hibernate"];

export function parseExcludedStacks(saved: string | null | undefined): string[] {
  return (saved ?? "").split(",").map((s) => s.trim()).filter(Boolean);
}

export function computeMatch(
  job: { title: string; description: string; tags?: string | null },
  excludedStacks: string[] = DEFAULT_EXCLUDED_STACKS
): MatchResult {
  const text = `${job.title} ${job.tags ?? ""} ${job.description}`
    .replace(/<[^>]*>/g, " ");

  const excluded = new Set(excludedStacks);
  const profile = PROFILE_SKILLS.filter((s) => !excluded.has(s.name));
  const others = [...OTHER_SKILLS, ...PROFILE_SKILLS.filter((s) => excluded.has(s.name))];

  const matchedDefs = profile.filter((s) => s.pattern.test(text));
  const missingDefs = others.filter((s) => s.pattern.test(text));
  const matched = matchedDefs.map((s) => s.name);
  const missing = missingDefs.map((s) => s.name);

  // Generic terms ("Back-end", "SQL"...) don't count toward the score.
  const specificMatched = matchedDefs.filter((s) => !GENERIC.has(s.name));

  // A deselected stack in the job title rules the job out entirely.
  const excludedDefs = PROFILE_SKILLS.filter((s) => excluded.has(s.name));
  if (excludedDefs.some((s) => s.pattern.test(job.title))) {
    return { score: 0, matched, missing };
  }

  // Like real ATS ranking, technologies named in the job title weigh more.
  const weight = (s: KeywordDef) => (s.pattern.test(job.title) ? TITLE_WEIGHT : 1);
  const have = specificMatched.reduce((sum, s) => sum + weight(s), 0);
  const lack = missingDefs.reduce((sum, s) => sum + weight(s), 0);

  if (have + lack === 0) return { score: null, matched, missing };

  return {
    score: Math.round((have / (have + lack)) * 100),
    matched,
    missing,
  };
}

export function isGoodMatch(result: MatchResult): boolean {
  const specific = result.matched.filter((m) => !GENERIC.has(m)).length;
  return result.score !== null && result.score >= MIN_MATCH_SCORE && specific >= MIN_MATCHED_SKILLS;
}
