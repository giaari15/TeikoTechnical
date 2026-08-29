export type Population = "b_cell" | "cd8_t_cell" | "cd4_t_cell" | "nk_cell" | "monocyte";
export type ResponseValue = "yes" | "no";
export type Unit = "subject_means" | "baseline";

/** Part 2 — one row per population per sample. */
export interface FrequencyRow {
  sample: string;
  total_count: number;
  population: Population;
  count: number;
  percentage: number;
}

export interface SummaryPage {
  total: number;
  page: number;
  page_size: number;
  rows: FrequencyRow[];
}

/** Part 3 — Welch's t-test + Benjamini-Hochberg per population. */
export interface StatRow {
  population: Population;
  n_responder: number;
  n_non_responder: number;
  mean_responder: number;
  mean_non_responder: number;
  difference: number;
  cohens_d: number;
  t_stat: number;
  p_value: number;
  q_value: number;
  significant: boolean;
}

export interface StatsResult {
  unit: Unit;
  test: string;
  rows: StatRow[];
}

/** Part 3 — raw points so Plotly draws the boxes client-side. */
export interface BoxplotPoint {
  subject_id: string;
  population: Population;
  response: ResponseValue;
  percentage: number;
}

export interface BoxplotResult {
  unit: Unit;
  points: BoxplotPoint[];
}

/** Part 4 — baseline melanoma/miraclib/PBMC cohort. */
export interface BaselineSample {
  sample_id: string;
  subject_id: string;
  project: string;
  response: ResponseValue;
  sex: "M" | "F";
  age: number;
}

export interface BaselineCohort {
  n_samples: number;
  n_subjects: number;
  by_project: { project: string; n_samples: number }[];
  by_response: { response: ResponseValue; n_subjects: number }[];
  by_sex: { sex: "M" | "F"; n_subjects: number }[];
  samples: BaselineSample[];
}

export interface CohortFilters {
  condition: string;
  treatment: string;
  sample_type: string;
}

export interface FilterCombo {
  condition: string;
  treatment: string;
  sample_type: string;
  has_response: boolean;
}

export interface FilterOptions {
  combinations: FilterCombo[];
  timepoints: number[];
}

export interface Facets {
  condition: string[];
  treatment: string[];
  sample_type: string[];
  sex: string[];
  response: string[];
  population: string[];
  timepoint: number[];
}

export type FacetKey = keyof Facets;

export type MeanSelection = Record<FacetKey, string[]>;

export interface CohortMean {
  mean_count: number;
  sd: number;
  median: number;
  q1: number;
  q3: number;
  ci_low: number | null;
  ci_high: number | null;
  n_rows: number;
  n_samples: number;
  n_subjects: number;
}