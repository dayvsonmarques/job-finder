import { JobSearchResult } from "@/types";
import { JOB_SOURCES, JobSourceKey } from "./constants";
import { PROFILE_SKILLS } from "./ats-match";
import { detectState, stateName } from "./location";

const FETCH_TIMEOUT = 15000;

async function safeFetchJson<T>(url: string, options: RequestInit = {}): Promise<T | null> {
  try {
    const { headers: optHeaders, ...restOptions } = options;
    const mergedHeaders: Record<string, string> = {
      Accept: "application/json",
      ...(optHeaders as Record<string, string> || {}),
    };
    const response = await fetch(url, {
      headers: mergedHeaders,
      signal: AbortSignal.timeout(FETCH_TIMEOUT),
      ...restOptions,
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

interface JSearchResponse {
  data: {
    job_id: string;
    employer_name: string;
    job_title: string;
    job_description: string;
    job_apply_link: string;
    job_city: string;
    job_state: string;
    job_country: string;
    job_posted_at_datetime_utc: string;
    job_min_salary: number | null;
    job_max_salary: number | null;
    job_salary_currency: string | null;
    job_required_skills: string[] | null;
  }[];
}

async function fetchJSearchJobs(keywords: string, location: string): Promise<JobSearchResult[]> {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) return [];

  const loc = location || "Brasil";
  const query = `${keywords} in ${loc}`;
  const params = new URLSearchParams({
    query,
    page: "1",
    num_pages: "2",
    date_posted: "month",
    remote_jobs_only: "false",
    country: "BR",
  });

  const data = await safeFetchJson<JSearchResponse>(
    `https://jsearch.p.rapidapi.com/search?${params}`,
    {
      headers: {
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": "jsearch.p.rapidapi.com",
      },
    }
  );

  if (!data?.data) return [];

  return data.data.map((job) => {
    const salary = formatSalary(job.job_min_salary, job.job_max_salary, job.job_salary_currency);
    const loc = [job.job_city, job.job_state, job.job_country].filter(Boolean).join(", ");

    return {
      title: job.job_title,
      company: job.employer_name || "Empresa não informada",
      location: loc || "N/A",
      description: job.job_description || "",
      url: job.job_apply_link,
      source: JOB_SOURCES.JSEARCH,
      salary: salary || undefined,
      tags: job.job_required_skills?.join(", ") || undefined,
      postedAt: job.job_posted_at_datetime_utc ? new Date(job.job_posted_at_datetime_utc) : undefined,
      externalId: job.job_id,
    };
  });
}

function formatSalary(min: number | null, max: number | null, currency: string | null): string | null {
  if (!min && !max) return null;
  const cur = currency || "BRL";
  if (min && max) return `${cur} ${min.toLocaleString("pt-BR")} - ${max.toLocaleString("pt-BR")}`;
  if (min) return `${cur} ${min.toLocaleString("pt-BR")}+`;
  return `até ${cur} ${max!.toLocaleString("pt-BR")}`;
}

function cleanKeywords(keywords: string): string {
  return keywords
    .replace(/\b(remoto|remote|brasil|brazil|vagas?|h[ií]brido|presencial)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/,\s*,/g, ",")
    .replace(/^[,\s]+|[,\s]+$/g, "")
    .trim();
}

const ROLE_WORDS = /^(desenvolvedor[a]?|developer|programador[a]?|engenheiro[a]?|analista|s[eê]nior|pleno|j[uú]nior|de|of|e)$/i;

/** Profile-based role queries — Gupy only searches job titles. */
const PROFILE_QUERIES = ["full stack", "front-end", "frontend", "react", "node", "php", "wordpress", "next.js"];

function buildTitleQueries(keywords: string): string[] {
  const phrases = cleanKeywords(keywords).split(",").map((p) => p.trim()).filter(Boolean);
  const tokens = phrases.flatMap((p) => p.split(" ")).filter((t) => t.length > 1 && !ROLE_WORDS.test(t));
  return [...new Set([...phrases, ...tokens, ...PROFILE_QUERIES].map((q) => q.toLowerCase()))];
}

interface GupyJob {
  id: number;
  name: string;
  description: string;
  careerPageName: string;
  type: string;
  publishedDate: string;
  workplaceType?: string;
  city?: string;
  state?: string;
  jobUrl: string;
}

const BR_STATES = new Set(
  [
    "acre", "alagoas", "amapá", "amazonas", "bahia", "ceará", "distrito federal", "espírito santo",
    "goiás", "maranhão", "mato grosso", "mato grosso do sul", "minas gerais", "pará", "paraíba",
    "paraná", "pernambuco", "piauí", "rio de janeiro", "rio grande do norte", "rio grande do sul",
    "rondônia", "roraima", "santa catarina", "são paulo", "sergipe", "tocantins",
  ]
);

/** Gupy also lists jobs in other LatAm countries; keep Brazil (or unspecified/remote) only. */
function isBrazilGupyJob(job: GupyJob): boolean {
  const state = job.state?.trim().toLowerCase();
  if (state) return BR_STATES.has(state);
  return !job.city?.trim();
}

const WORKPLACE_LABEL: Record<string, string> = {
  remote: "Remoto",
  hybrid: "Híbrido",
  "on-site": "Presencial",
};

/** Broad titles used only for state-scoped searches, where volume is low. */
const STATE_QUERIES = ["desenvolvedor", "programador", "analista de sistemas", "web"];

async function fetchGupyJobs(_query: string, location: string, rawKeywords: string): Promise<JobSearchResult[]> {
  const queries = buildTitleQueries(rawKeywords);
  const state = stateName(detectState(location) ?? "");

  const searches: Record<string, string>[] = [
    ...queries.map((q) => ({ jobName: q })),
    ...(state ? [...new Set([...queries, ...STATE_QUERIES])].map((q) => ({ jobName: q, state })) : []),
  ];

  const pages = await Promise.all(
    searches.map((params) =>
      safeFetchJson<{ data: GupyJob[] }>(
        `https://portal.gupy.io/api/job-search/jobs?${new URLSearchParams({ ...params, limit: "100", offset: "0" })}`,
        { headers: { "User-Agent": "Mozilla/5.0 (work-finder)" } }
      )
    )
  );

  const seen = new Set<number>();
  return pages
    .flatMap((p) => p?.data ?? [])
    .filter((job) => !seen.has(job.id) && seen.add(job.id) && isBrazilGupyJob(job))
    .map((job) => {
      const place = [job.city, job.state].filter(Boolean).join(", ");
      const mode = job.workplaceType ? WORKPLACE_LABEL[job.workplaceType] : undefined;
      return {
        title: job.name,
        company: job.careerPageName || "Empresa não informada",
        location: [mode, place || "Brasil"].filter(Boolean).join(" - "),
        description: job.description || "",
        url: job.jobUrl,
        source: JOB_SOURCES.GUPY,
        tags: mode,
        postedAt: job.publishedDate ? new Date(job.publishedDate) : undefined,
        externalId: String(job.id),
      };
    });
}

interface AdzunaResponse {
  results: {
    id: string;
    title: string;
    description: string;
    redirect_url: string;
    created: string;
    company?: { display_name?: string };
    location?: { display_name?: string };
    category?: { label?: string };
    salary_min?: number;
    salary_max?: number;
  }[];
}

async function fetchAdzunaJobs(_query: string, location: string, rawKeywords: string): Promise<JobSearchResult[]> {
  const appId = process.env.ADZUNA_APP_ID;
  const appKey = process.env.ADZUNA_APP_KEY;
  if (!appId || !appKey) return [];

  const what = cleanKeywords(rawKeywords).replace(/,/g, " ");
  const where = stateName(detectState(location) ?? "");
  const requests = [1, 2].map((page) =>
    safeFetchJson<AdzunaResponse>(
      `https://api.adzuna.com/v1/api/jobs/br/search/${page}?${new URLSearchParams({
        app_id: appId,
        app_key: appKey,
        what_or: what,
        ...(where && { where }),
        results_per_page: "50",
        max_days_old: "30",
        sort_by: "date",
      })}`
    )
  );

  const results = (await Promise.all(requests)).flatMap((r) => r?.results ?? []);
  const seen = new Set<string>();

  return results
    .filter((job) => !seen.has(job.id) && seen.add(job.id))
    .map((job) => ({
      title: job.title.replace(/<[^>]*>/g, ""),
      company: job.company?.display_name || "Empresa não informada",
      location: job.location?.display_name || "Brasil",
      description: job.description || "",
      url: job.redirect_url,
      source: JOB_SOURCES.ADZUNA,
      salary: formatSalary(job.salary_min ?? null, job.salary_max ?? null, "BRL") || undefined,
      tags: job.category?.label,
      postedAt: job.created ? new Date(job.created) : undefined,
      externalId: job.id,
    }));
}

interface OpenAIResponseItem {
  type: string;
  content?: { type: string; text?: string }[];
}

interface OpenAIResponseBody {
  output: OpenAIResponseItem[];
}

interface OpenAIJobResult {
  title?: string;
  company?: string;
  location?: string;
  description?: string;
  url?: string;
  salary?: string | null;
  tags?: string | null;
  postedAt?: string | null;
}

async function fetchOpenAIJobs(keywords: string, location: string): Promise<JobSearchResult[]> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return [];

  const loc = location || "Brasil";

  const prompt =
    `Busque vagas de emprego REAIS publicadas recentemente (últimos 30 dias) com os seguintes critérios:\n` +
    `- Palavras-chave: ${keywords}\n` +
    `- Perfil do candidato (priorize vagas que exijam estas tecnologias): ${PROFILE_SKILLS.map((s) => s.name).join(", ")}\n` +
    `- Localização: ${loc} (apenas vagas para atuação no Brasil — presencial, híbrido ou remoto baseado no Brasil)\n\n` +
    `Busque em sites como LinkedIn, Indeed, Glassdoor, Gupy, Catho, Vagas.com, Programathor, GeekHunter, Remotar, Trampos.co e outros.\n\n` +
    `Retorne APENAS um JSON array válido com objetos contendo estes campos:\n` +
    `- "title": título da vaga\n` +
    `- "company": nome da empresa\n` +
    `- "location": cidade/estado ou "Remoto - Brasil"\n` +
    `- "description": descrição breve (2-3 frases sobre a vaga)\n` +
    `- "url": link direto para a vaga (URL completa e real)\n` +
    `- "salary": informação salarial se disponível, ou null\n` +
    `- "tags": tecnologias/skills separadas por vírgula\n` +
    `- "postedAt": data de publicação ISO 8601 ou null\n\n` +
    `Retorne pelo menos 15 vagas reais e atuais se disponíveis. ` +
    `APENAS o JSON array, sem texto adicional, sem markdown, sem code blocks.`;

  try {
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-5.4-mini",
        tools: [{ type: "web_search" }],
        input: prompt,
      }),
      signal: AbortSignal.timeout(150000),
    });

    if (!res.ok) return [];

    const data: OpenAIResponseBody = await res.json();

    const messageOutput = data.output?.find((o) => o.type === "message");
    const textContent = messageOutput?.content?.find((c) => c.type === "output_text");
    const text = textContent?.text;

    if (!text) return [];

    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return [];

    let jobs: OpenAIJobResult[];
    try {
      jobs = JSON.parse(jsonMatch[0]);
    } catch {
      return [];
    }

    if (!Array.isArray(jobs)) return [];

    return jobs
      .filter((job) => job.title && job.url)
      .map((job) => ({
        title: job.title || "",
        company: job.company || "Empresa não informada",
        location: job.location || "Brasil",
        description: job.description || "",
        url: job.url || "",
        source: JOB_SOURCES.OPENAI,
        salary: job.salary || undefined,
        tags: job.tags || undefined,
        postedAt: job.postedAt ? new Date(job.postedAt) : undefined,
        externalId: undefined,
      }));
  } catch {
    return [];
  }
}

/**
 * @param query   AI-enhanced query (English) — used by global aggregators
 * @param rawKeywords keywords as typed by the user (Portuguese) — used by Brazilian sources
 */
type FetcherFn = (query: string, location: string, rawKeywords: string) => Promise<JobSearchResult[]>;

const SOURCE_FETCHERS: Record<JobSourceKey, FetcherFn> = {
  GUPY: fetchGupyJobs,
  ADZUNA: fetchAdzunaJobs,
  OPENAI: fetchOpenAIJobs,
  JSEARCH: fetchJSearchJobs,
};

export async function searchJobs(
  keywords: string,
  location: string = "",
  enabledSources: string[] = [],
  rawKeywords: string = keywords
): Promise<JobSearchResult[]> {
  const entries = Object.entries(SOURCE_FETCHERS) as [JobSourceKey, FetcherFn][];

  const fetchers = enabledSources.length > 0
    ? entries.filter(([key]) => enabledSources.includes(key))
    : entries;

  const results = await Promise.allSettled(
    fetchers.map(([, fn]) => fn(keywords, location, rawKeywords))
  );

  return results
    .filter(
      (r): r is PromiseFulfilledResult<JobSearchResult[]> =>
        r.status === "fulfilled"
    )
    .flatMap((r) => r.value);
}
