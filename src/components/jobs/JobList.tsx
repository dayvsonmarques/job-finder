"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import { Job, JobFilter } from "@/types";
import { JobCard } from "./JobCard";
import { Loader2, Search, SearchX, RefreshCw, Sparkles, MapPin, ChevronLeft, ChevronRight } from "lucide-react";
import { clsx } from "clsx";
import { BR_STATES, WORK_MODE_LABEL, WorkMode, stateCities } from "@/lib/location";

type SelectableMode = Exclude<WorkMode, "unknown">;
const ALL_MODES = Object.keys(WORK_MODE_LABEL) as SelectableMode[];

interface LocationFilter {
  uf: string; // "" = todo o Brasil
  city: string; // "" = todas as cidades do estado
  modes: SelectableMode[];
  remoteAnywhere: boolean; // with a state selected, also show remote jobs from anywhere in Brazil
}

const LOCATION_FILTER_KEY = "work-finder:location-filter";
const PAGE_SIZE = 20;
const DEFAULT_LOCATION_FILTER: LocationFilter = { uf: "PE", city: "", modes: ALL_MODES, remoteAnywhere: true };

function readLocationFilter(): LocationFilter {
  try {
    const saved = localStorage.getItem(LOCATION_FILTER_KEY);
    return saved ? { ...DEFAULT_LOCATION_FILTER, ...JSON.parse(saved) } : DEFAULT_LOCATION_FILTER;
  } catch {
    return DEFAULT_LOCATION_FILTER;
  }
}

function matchesLocation(job: Job, f: LocationFilter): boolean {
  const allModes = f.modes.length === ALL_MODES.length;
  const modeOk = job.workMode === "unknown" ? allModes : f.modes.includes(job.workMode);
  if (!modeOk) return false;
  const placeOk = !f.uf || (job.uf === f.uf && (!f.city || job.city === f.city));
  if (placeOk) return true;
  return f.remoteAnywhere && job.workMode === "remote";
}

interface JobListProps {
  filter: JobFilter;
  showSearchControls?: boolean;
}

async function loadJobs(filter: JobFilter): Promise<Job[] | null> {
  try {
    const params = new URLSearchParams({ filter });
    const res = await fetch(`/api/jobs?${params}`);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function JobList({ filter, showSearchControls = false }: JobListProps) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [locationFilter, setLocationFilter] = useState<LocationFilter>(DEFAULT_LOCATION_FILTER);
  const [searching, setSearching] = useState(false);
  const [page, setPage] = useState(1);
  const [searchResult, setSearchResult] = useState<{ found: number; saved: number; discarded?: number; aiSummarized: number; aiEnhanced: boolean } | null>(null);

  const fetchJobs = useCallback(async () => {
    const data = await loadJobs(filter);
    if (data) setJobs(data);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    let active = true;
    loadJobs(filter).then((data) => {
      if (!active) return;
      setLocationFilter(readLocationFilter());
      if (data) setJobs(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [filter]);

  useEffect(() => {
    const handleFocus = () => fetchJobs();
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [fetchJobs]);

  const triggerSearch = async () => {
    try {
      setSearching(true);
      setSearchResult(null);
      const res = await fetch("/api/jobs/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uf: locationFilter.uf }),
      });
      if (res.ok) {
        const data = await res.json();
        setSearchResult(data);
        setTimeout(() => setSearchResult(null), 8000);
      }
    } catch {
    } finally {
      setSearching(false);
      fetchJobs();
    }
  };

  const toggleFavorite = async (id: string) => {
    await fetch("/api/jobs/favorite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });

    if (filter === "favorite") {
      setJobs((prev) => prev.filter((j) => j.id !== id));
    } else {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === id ? { ...j, isFavorite: !j.isFavorite } : j
        )
      );
    }
  };

  const toggleSubmitted = async (id: string) => {
    await fetch("/api/jobs/submitted", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });

    if (filter === "submitted") {
      setJobs((prev) => prev.filter((j) => j.id !== id));
    } else {
      setJobs((prev) =>
        prev.map((j) =>
          j.id === id ? { ...j, isSubmitted: !j.isSubmitted } : j
        )
      );
    }
  };

  const updateLocationFilter = (patch: Partial<LocationFilter>) => {
    setPage(1);
    setLocationFilter((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(LOCATION_FILTER_KEY, JSON.stringify(next));
      return next;
    });
  };

  const toggleMode = (mode: SelectableMode) => {
    const modes = locationFilter.modes.includes(mode)
      ? locationFilter.modes.filter((m) => m !== mode)
      : [...locationFilter.modes, mode];
    if (modes.length > 0) updateLocationFilter({ modes });
  };

  const filteredJobs = useMemo(() => {
    const byLocation = showSearchControls
      ? jobs.filter((job) => matchesLocation(job, locationFilter))
      : jobs;
    if (!searchTerm) return byLocation;
    const term = searchTerm.toLowerCase();
    return byLocation.filter(
      (job) =>
        job.title.toLowerCase().includes(term) ||
        job.company.toLowerCase().includes(term) ||
        job.location.toLowerCase().includes(term) ||
        (job.tags?.toLowerCase().includes(term) ?? false)
    );
  }, [jobs, searchTerm, locationFilter, showSearchControls]);

  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageJobs = filteredJobs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const goToPage = (n: number) => {
    setPage(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Filtrar vagas..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setPage(1);
            }}
            className="w-full pl-10 pr-4 py-3 rounded-lg border border-gray-200 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        {showSearchControls && (
          <button
            onClick={triggerSearch}
            disabled={searching}
            className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors shrink-0"
          >
            <RefreshCw
              className={`w-5 h-5 ${searching ? "animate-spin" : ""}`}
            />
            {searching ? "Buscando..." : "Buscar Agora"}
          </button>
        )}
      </div>

      {showSearchControls && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm text-gray-600">
            <MapPin className="w-4 h-4" />
            <select
              value={locationFilter.uf}
              onChange={(e) => updateLocationFilter({ uf: e.target.value, city: "" })}
              className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todo o Brasil</option>
              {BR_STATES.map((s) => (
                <option key={s.uf} value={s.uf}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>

          {locationFilter.uf && (
            <select
              value={locationFilter.city}
              onChange={(e) => updateLocationFilter({ city: e.target.value })}
              aria-label="Cidade"
              className="px-3 py-2 rounded-lg border border-gray-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">Todas as cidades</option>
              {stateCities(locationFilter.uf).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}

          <div className="flex gap-2">
            {ALL_MODES.map((mode) => {
              const active = locationFilter.modes.includes(mode);
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleMode(mode)}
                  className={clsx(
                    "px-3 py-1.5 rounded-full border text-sm font-medium transition-colors",
                    active
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 bg-white text-gray-400 hover:border-gray-300"
                  )}
                >
                  {WORK_MODE_LABEL[mode]}
                </button>
              );
            })}
          </div>

          {locationFilter.uf && locationFilter.modes.includes("remote") && (
            <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
              <input
                type="checkbox"
                checked={locationFilter.remoteAnywhere}
                onChange={(e) => updateLocationFilter({ remoteAnywhere: e.target.checked })}
                className="w-4 h-4 rounded-sm border-gray-300 text-blue-600"
              />
              Incluir remotas de todo o Brasil
            </label>
          )}
        </div>
      )}

      {searchResult && (
        <div className="flex items-center gap-3 px-4 py-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">
          <span>
            {searchResult.found} vagas encontradas, {searchResult.saved} com ≥50% de match ATS{searchResult.discarded ? `, ${searchResult.discarded} descartadas` : ""}
          </span>
          {searchResult.aiEnhanced && (
            <span className="flex items-center gap-1 text-purple-600">
              <Sparkles className="w-3 h-3" />
              Query otimizada por IA
            </span>
          )}
          {searchResult.aiSummarized > 0 && (
            <span className="flex items-center gap-1 text-purple-600">
              <Sparkles className="w-3 h-3" />
              {searchResult.aiSummarized} resumidas por IA
            </span>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
          <SearchX className="w-16 h-16 mb-4" />
          <p className="text-lg">Nenhuma vaga encontrada</p>
          {showSearchControls && (
            <p className="text-sm mt-2">
              Configure suas palavras-chave em Configurações e clique em Buscar
            </p>
          )}
        </div>
      ) : (
        <>
          <p className="text-sm text-gray-500">
            {filteredJobs.length} vaga{filteredJobs.length !== 1 && "s"}{" "}
            encontrada{filteredJobs.length !== 1 && "s"}
            {totalPages > 1 && ` · página ${currentPage} de ${totalPages}`}
          </p>
          <div className="grid grid-cols-1 gap-4 w-full">
            {pageJobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                onToggleFavorite={toggleFavorite}
                onToggleSubmitted={toggleSubmitted}
              />
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="flex items-center justify-center gap-2 pt-2" aria-label="Paginação">
              <button
                type="button"
                onClick={() => goToPage(currentPage - 1)}
                disabled={currentPage === 1}
                aria-label="Página anterior"
                className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => goToPage(n)}
                  aria-current={n === currentPage ? "page" : undefined}
                  className={clsx(
                    "min-w-9 px-3 py-1.5 rounded-lg border text-sm font-medium",
                    n === currentPage
                      ? "border-blue-500 bg-blue-600 text-white"
                      : "border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                  )}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                onClick={() => goToPage(currentPage + 1)}
                disabled={currentPage === totalPages}
                aria-label="Próxima página"
                className="p-2 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </nav>
          )}
        </>
      )}
    </div>
  );
}
