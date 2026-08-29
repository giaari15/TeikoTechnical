import type {
  BaselineCohort,
  BoxplotResult,
  CohortFilters,
  CohortMean,
  Facets,
  FilterOptions,
  StatsResult,
  SummaryPage,
  Unit,
} from "./types";

async function get<T>(path: string, params: Record<string, string | number> = {}): Promise<T> {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)])
  ).toString();

  const res = await fetch(`/api${path}${qs ? `?${qs}` : ""}`);
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    throw new Error(detail?.detail ?? `${res.status} ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

export const fetchSummary = (page: number, pageSize: number, sample?: string) =>
  get<SummaryPage>("/summary", {
    page,
    page_size: pageSize,
    ...(sample ? { sample } : {}),
  });

export const fetchStats = (unit: Unit, filters: CohortFilters) =>
  get<StatsResult>("/stats", { unit, ...filters });

export const fetchBoxplot = (unit: Unit, filters: CohortFilters) =>
  get<BoxplotResult>("/boxplot", { unit, ...filters });

export const fetchBaselineCohort = (filters: CohortFilters, timepoint: number | null) =>
  get<BaselineCohort>("/baseline-cohort", {
    ...filters,
    timepoint: timepoint === null ? "all" : timepoint,
  });

export const fetchFilters = () => get<FilterOptions>("/filters");

export const fetchFacets = () => get<Facets>("/facets");

/** Repeats a param per selected value: ?sex=M&sex=F. Empty array = no filter. */
export const fetchCohortMean = (selection: Record<string, string[]>) => {
  const qs = new URLSearchParams();
  for (const [key, values] of Object.entries(selection)) {
    for (const v of values) qs.append(key, v);
  }
  const suffix = qs.toString();
  return get<CohortMean>(`/cohort-mean${suffix ? `?${suffix}` : ""}`);
};