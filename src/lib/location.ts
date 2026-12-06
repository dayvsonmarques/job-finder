export type WorkMode = "remote" | "hybrid" | "onsite" | "unknown";

export const WORK_MODE_LABEL: Record<Exclude<WorkMode, "unknown">, string> = {
  remote: "Remoto",
  hybrid: "Híbrido",
  onsite: "Presencial",
};

export const BR_STATES: { uf: string; name: string; cities: string[] }[] = [
  { uf: "AC", name: "Acre", cities: ["Rio Branco"] },
  { uf: "AL", name: "Alagoas", cities: ["Maceió"] },
  { uf: "AP", name: "Amapá", cities: ["Macapá"] },
  { uf: "AM", name: "Amazonas", cities: ["Manaus"] },
  { uf: "BA", name: "Bahia", cities: ["Salvador", "Feira de Santana"] },
  { uf: "CE", name: "Ceará", cities: ["Fortaleza"] },
  { uf: "DF", name: "Distrito Federal", cities: ["Brasília"] },
  { uf: "ES", name: "Espírito Santo", cities: ["Vitória", "Vila Velha"] },
  { uf: "GO", name: "Goiás", cities: ["Goiânia", "Anápolis"] },
  { uf: "MA", name: "Maranhão", cities: ["São Luís"] },
  { uf: "MT", name: "Mato Grosso", cities: ["Cuiabá"] },
  { uf: "MS", name: "Mato Grosso do Sul", cities: ["Campo Grande"] },
  { uf: "MG", name: "Minas Gerais", cities: ["Belo Horizonte", "Uberlândia", "Juiz de Fora"] },
  { uf: "PA", name: "Pará", cities: ["Belém"] },
  { uf: "PB", name: "Paraíba", cities: ["João Pessoa", "Campina Grande"] },
  { uf: "PR", name: "Paraná", cities: ["Curitiba", "Londrina", "Maringá"] },
  {
    uf: "PE",
    name: "Pernambuco",
    cities: [
      "Recife", "Olinda", "Jaboatão", "Jaboatão dos Guararapes", "Caruaru", "Petrolina",
      "Cabo de Santo Agostinho", "Ipojuca", "Camaragibe", "Igarassu", "Goiana", "Garanhuns", "Suape",
    ],
  },
  { uf: "PI", name: "Piauí", cities: ["Teresina"] },
  { uf: "RJ", name: "Rio de Janeiro", cities: ["Niterói"] },
  { uf: "RN", name: "Rio Grande do Norte", cities: ["Natal", "Mossoró"] },
  { uf: "RS", name: "Rio Grande do Sul", cities: ["Porto Alegre", "Caxias do Sul"] },
  { uf: "RO", name: "Rondônia", cities: ["Porto Velho"] },
  { uf: "RR", name: "Roraima", cities: ["Boa Vista"] },
  { uf: "SC", name: "Santa Catarina", cities: ["Florianópolis", "Joinville", "Blumenau"] },
  { uf: "SP", name: "São Paulo", cities: ["Campinas", "Santos", "Ribeirão Preto", "Barueri", "São José dos Campos"] },
  { uf: "SE", name: "Sergipe", cities: ["Aracaju"] },
  { uf: "TO", name: "Tocantins", cities: ["Palmas"] },
];

const normalize = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Longest names first so "Rio Grande do Sul" wins over "Rio de Janeiro"-like partial hits.
const STATE_MATCHERS = BR_STATES.flatMap((s) =>
  [s.name, ...s.cities].map((term) => ({ uf: s.uf, term: normalize(term) }))
).sort((a, b) => b.term.length - a.term.length);

/** Detects the Brazilian state (UF) of a location string, e.g. "Recife, PE" → "PE". */
export function detectState(location: string): string | null {
  if (!location) return null;
  const text = normalize(location);

  for (const { uf, term } of STATE_MATCHERS) {
    if (new RegExp(`(^|[^a-z])${term}([^a-z]|$)`).test(text)) return uf;
  }

  // UF codes: "Recife - PE", "Recife/PE", "Recife, PE, BR"
  const code = location.match(/(?:^|[\s,/-])([A-Z]{2})(?=$|[\s,/-])/g);
  for (const c of code ?? []) {
    const uf = c.replace(/[\s,/-]/g, "");
    if (BR_STATES.some((s) => s.uf === uf)) return uf;
  }
  return null;
}

/** Short names that refer to a canonical city ("Jaboatão" → "Jaboatão dos Guararapes"). */
const CITY_ALIASES: Record<string, string> = {
  "Jaboatão": "Jaboatão dos Guararapes",
  Suape: "Ipojuca",
};

/** Cities shown in the filter for a state (aliases removed). */
export function stateCities(uf: string): string[] {
  const cities = BR_STATES.find((s) => s.uf === uf)?.cities ?? [];
  return cities.filter((c) => !(c in CITY_ALIASES));
}

const CITY_MATCHERS = BR_STATES.flatMap((s) =>
  s.cities.map((city) => ({ city: CITY_ALIASES[city] ?? city, term: normalize(city) }))
).sort((a, b) => b.term.length - a.term.length);

/** Detects the city of a location string, e.g. "Recife - PE" → "Recife". */
export function detectCity(location: string): string | null {
  if (!location) return null;
  const text = normalize(location);
  for (const { city, term } of CITY_MATCHERS) {
    if (new RegExp(`(^|[^a-z])${term}([^a-z]|$)`).test(text)) return city;
  }
  return null;
}

export function stateName(uf: string): string | null {
  return BR_STATES.find((s) => s.uf === uf)?.name ?? null;
}

const REMOTE = /\bremot[oa]s?\b|\bremote\b|home[\s-]?office|teletrabalho|anywhere/i;
const HYBRID = /h[ií]brid[oa]|\bhybrid\b/i;
const ONSITE = /\bpresencial\b|\bon[\s-]?site\b/i;

const DESC_REMOTE = /100\s*%\s*remot|trabalho\s+remoto|vaga\s+remota|(modelo|regime|formato)\s+(de\s+trabalho\s+)?remoto|fully\s+remote/i;
const DESC_HYBRID = /(modelo|regime|formato)\s+(de\s+trabalho\s+)?h[ií]brido/i;
const DESC_ONSITE = /(modelo|regime|formato)\s+(de\s+trabalho\s+)?presencial|trabalho\s+presencial|vaga\s+presencial/i;

/** Detects whether a job is remote, hybrid or on-site. */
export function detectWorkMode(job: {
  title: string;
  location: string;
  tags?: string | null;
  description?: string;
}): WorkMode {
  const head = `${job.location} ${job.title} ${job.tags ?? ""}`;
  if (HYBRID.test(head)) return "hybrid";
  if (REMOTE.test(head)) return "remote";
  if (ONSITE.test(head)) return "onsite";

  const desc = job.description ?? "";
  if (DESC_HYBRID.test(desc)) return "hybrid";
  if (DESC_REMOTE.test(desc)) return "remote";
  if (DESC_ONSITE.test(desc)) return "onsite";

  // A specific city/state with no remote/hybrid mention is almost always on-site.
  return detectState(job.location) ? "onsite" : "unknown";
}
