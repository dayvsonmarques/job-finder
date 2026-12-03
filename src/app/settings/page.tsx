"use client";

import { useState, useEffect } from "react";
import { SEARCH_INTERVALS, JOB_SOURCES, ALL_SOURCE_KEYS, JobSourceKey, parseEnabledSources as parseSavedSources } from "@/lib/constants";
import { SearchConfig } from "@/types";
import { SELECTABLE_STACKS, parseExcludedStacks } from "@/lib/ats-match";
import { Save, Loader2, Settings, Clock, Sparkles, Key, CheckCircle2, XCircle, Layers } from "lucide-react";
import { clsx } from "clsx";

interface ApiStatus {
  groq: boolean;
  rapidApi: boolean;
  adzuna: boolean;
  openai: boolean;
}

function parseEnabledSources(raw: string): Set<JobSourceKey> {
  if (!raw) return new Set(ALL_SOURCE_KEYS);
  const parsed = parseSavedSources(raw);
  return parsed.length > 0 ? new Set(parsed) : new Set(ALL_SOURCE_KEYS);
}

function serializeEnabledSources(sources: Set<JobSourceKey>): string {
  return Array.from(sources).join(",");
}

const SOURCE_DESCRIPTIONS: Record<JobSourceKey, string> = {
  OPENAI: "Busca vagas em tempo real na internet usando IA (requer OpenAI API Key)",
  JSEARCH: "LinkedIn, Indeed, Glassdoor e mais (requer RapidAPI Key)",
  GUPY: "Vagas de empresas brasileiras na Gupy (sem chave)",
  ADZUNA: "Agregador de vagas no Brasil (requer ADZUNA_APP_ID e ADZUNA_APP_KEY)",
};

export default function SettingsPage() {
  const [config, setConfig] = useState<SearchConfig | null>(null);
  const [enabledSources, setEnabledSources] = useState<Set<JobSourceKey>>(new Set(ALL_SOURCE_KEYS));
  const [excludedStacks, setExcludedStacks] = useState<Set<string>>(new Set());
  const [apiStatus, setApiStatus] = useState<ApiStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("/api/settings").then((r) => r.json()),
      fetch("/api/status").then((r) => r.json()),
    ]).then(([configData, statusData]) => {
      setConfig(configData);
      setEnabledSources(parseEnabledSources(configData.enabledSources));
      setExcludedStacks(new Set(parseExcludedStacks(configData.excludedStacks)));
      setApiStatus(statusData);
      setLoading(false);
    });
  }, []);

  const toggleSource = (key: JobSourceKey) => {
    setEnabledSources((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleStack = (stack: string) => {
    setExcludedStacks((prev) => {
      const next = new Set(prev);
      if (next.has(stack)) {
        next.delete(stack);
      } else {
        next.add(stack);
      }
      return next;
    });
  };

  const toggleAllSources = () => {
    setEnabledSources((prev) =>
      prev.size === ALL_SOURCE_KEYS.length ? new Set() : new Set(ALL_SOURCE_KEYS)
    );
  };

  const handleSave = async () => {
    if (!config) return;
    setSaving(true);
    await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...config,
        enabledSources: serializeEnabledSources(enabledSources),
        excludedStacks: Array.from(excludedStacks).join(","),
      }),
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  if (loading || !config) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Settings className="w-8 h-8 text-gray-600" />
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Configurações</h1>
          <p className="text-sm text-gray-500">
            Gerencie suas preferências de busca
          </p>
        </div>
      </div>

      {apiStatus && (
        <div className="max-w-2xl bg-gradient-to-r from-purple-50 to-blue-50 rounded-xl border border-purple-200 p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Key className="w-5 h-5 text-purple-600" />
            <h2 className="text-sm font-semibold text-purple-900">Status das Integrações</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { key: "openai" as const, label: "OpenAI Web Search", icon: true },
              { key: "rapidApi" as const, label: "JSearch (RapidAPI)" },
              { key: "adzuna" as const, label: "Adzuna" },
              { key: "groq" as const, label: "Groq IA", icon: true },
            ].map(({ key, label, icon }) => (
              <div key={key} className="flex items-center gap-2 text-sm">
                {apiStatus[key] ? (
                  <CheckCircle2 className="w-4 h-4 text-green-600" />
                ) : (
                  <XCircle className="w-4 h-4 text-red-400" />
                )}
                <span className={apiStatus[key] ? "text-green-800" : "text-gray-500"}>
                  <span className="inline-flex items-center gap-1">
                    {icon && <Sparkles className="w-3 h-3" />}
                    {label}
                  </span>
                  {" "}— {apiStatus[key] ? "Configurado" : "Não configurado"}
                </span>
              </div>
            ))}
          </div>
          {(!apiStatus.openai || !apiStatus.rapidApi || !apiStatus.adzuna || !apiStatus.groq) && (
            <p className="text-xs text-purple-600">
              Configure as chaves no arquivo .env (OPENAI_API_KEY, RAPIDAPI_KEY, ADZUNA_APP_ID, ADZUNA_APP_KEY, GROQ_API_KEY) para habilitar todas as funcionalidades.
            </p>
          )}
        </div>
      )}

      <div className="max-w-2xl bg-white rounded-xl border border-gray-200 p-8 space-y-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Palavras-chave
          </label>
          <input
            type="text"
            value={config.keywords}
            onChange={(e) => setConfig({ ...config, keywords: e.target.value })}
            placeholder="Ex: React, Node.js, TypeScript"
            className="w-full px-4 py-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {apiStatus?.groq && (
            <p className="mt-1 text-xs text-purple-500 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              A IA otimizará automaticamente a query de busca
            </p>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Localização
          </label>
          <input
            type="text"
            value={config.location}
            onChange={(e) => setConfig({ ...config, location: e.target.value })}
            placeholder="Ex: Brasil, Remote, São Paulo"
            className="w-full px-4 py-3 rounded-lg border border-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
              <Layers className="w-4 h-4" />
              Stacks ({SELECTABLE_STACKS.length - excludedStacks.size}/{SELECTABLE_STACKS.length})
            </label>
            <button
              onClick={() =>
                setExcludedStacks((prev) => (prev.size === 0 ? new Set(SELECTABLE_STACKS) : new Set()))
              }
              className="text-xs text-blue-600 hover:text-blue-800 font-medium"
            >
              {excludedStacks.size === 0 ? "Desmarcar todas" : "Selecionar todas"}
            </button>
          </div>
          <p className="text-xs text-gray-400 mb-3">
            Desmarcadas contam contra a vaga no score ATS (como se não estivessem no seu currículo).
          </p>
          <div className="flex flex-wrap gap-2">
            {SELECTABLE_STACKS.map((stack) => {
              const active = !excludedStacks.has(stack);
              return (
                <button
                  key={stack}
                  type="button"
                  onClick={() => toggleStack(stack)}
                  aria-pressed={active}
                  className={clsx(
                    "px-3 py-1 rounded-full border text-xs font-medium transition-colors",
                    active
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-gray-200 text-gray-400 line-through hover:border-gray-300"
                  )}
                >
                  {stack}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <label className="block text-sm font-medium text-gray-700">
              Fontes de busca
            </label>
            <button
              onClick={toggleAllSources}
              className="text-xs text-blue-600 hover:text-blue-800 font-medium"
            >
              {enabledSources.size === ALL_SOURCE_KEYS.length
                ? "Desmarcar todas"
                : "Selecionar todas"}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3">
            {ALL_SOURCE_KEYS.map((key) => (
              <label
                key={key}
                className={clsx(
                  "flex items-start gap-3 px-4 py-3 rounded-lg border cursor-pointer transition-colors",
                  enabledSources.has(key)
                    ? "border-blue-500 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300",
                  key === "OPENAI" && !apiStatus?.openai && "opacity-60",
                  key === "JSEARCH" && !apiStatus?.rapidApi && "opacity-60",
                  key === "ADZUNA" && !apiStatus?.adzuna && "opacity-60"
                )}
              >
                <input
                  type="checkbox"
                  checked={enabledSources.has(key)}
                  onChange={() => toggleSource(key)}
                  className="w-4 h-4 mt-0.5 rounded-sm border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <div>
                  <span
                    className={clsx(
                      "text-sm font-medium",
                      enabledSources.has(key) ? "text-blue-700" : "text-gray-600"
                    )}
                  >
                    {JOB_SOURCES[key]}
                  </span>
                  <p className="text-xs text-gray-400 mt-0.5">
                    {SOURCE_DESCRIPTIONS[key]}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Intervalo de busca
          </label>
          <div className="grid grid-cols-4 gap-3">
            {SEARCH_INTERVALS.map((interval) => (
              <button
                key={interval.value}
                onClick={() =>
                  setConfig({ ...config, intervalHours: interval.value })
                }
                className={clsx(
                  "px-4 py-3 rounded-lg border text-sm font-medium transition-colors",
                  config.intervalHours === interval.value
                    ? "border-blue-500 bg-blue-50 text-blue-700"
                    : "border-gray-200 text-gray-600 hover:border-gray-300"
                )}
              >
                {interval.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between py-2">
          <div>
            <p className="text-sm font-medium text-gray-700">
              Busca automática
            </p>
            <p className="text-sm text-gray-500">
              Ativar busca periódica de vagas
            </p>
          </div>
          <button
            onClick={() => setConfig({ ...config, isActive: !config.isActive })}
            className={clsx(
              "relative w-12 h-6 rounded-full transition-colors",
              config.isActive ? "bg-blue-600" : "bg-gray-300"
            )}
          >
            <span
              className={clsx(
                "absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow-sm transition-transform",
                config.isActive && "translate-x-6"
              )}
            />
          </button>
        </div>

        {config.lastSearchAt && (
          <div className="flex items-center gap-2 text-sm text-gray-500 bg-gray-50 px-4 py-3 rounded-lg">
            <Clock className="w-4 h-4" />
            <span>
              Última busca:{" "}
              {new Date(config.lastSearchAt).toLocaleString("pt-BR")}
            </span>
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={saving}
          className={clsx(
            "flex items-center gap-2 px-6 py-3 rounded-lg text-white transition-colors",
            saved
              ? "bg-green-600"
              : "bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
          )}
        >
          {saving ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Save className="w-5 h-5" />
          )}
          {saving ? "Salvando..." : saved ? "Salvo com sucesso!" : "Salvar"}
        </button>
      </div>
    </div>
  );
}
