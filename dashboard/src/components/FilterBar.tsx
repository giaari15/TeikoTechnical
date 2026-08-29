import type { CohortFilters, FilterCombo } from "../types";

const DEFAULTS: CohortFilters = {
  condition: "melanoma",
  treatment: "miraclib",
  sample_type: "PBMC",
};

const isDefault = (f: CohortFilters) =>
  f.condition === DEFAULTS.condition &&
  f.treatment === DEFAULTS.treatment &&
  f.sample_type === DEFAULTS.sample_type;

const uniq = (xs: string[]) => [...new Set(xs)];

interface Props {
  combos: FilterCombo[];
  value: CohortFilters;
  onChange: (f: CohortFilters) => void;
  /** Pass these three to show a timepoint dropdown (Part 4 only). */
  timepoints?: number[];
  timepoint?: number | null;
  onTimepointChange?: (t: number | null) => void;
}

export function FilterBar({
  combos, value, onChange, timepoints, timepoint, onTimepointChange,
}: Props) {
  const conditions = uniq(combos.map((c) => c.condition));
  const treatments = uniq(
    combos.filter((c) => c.condition === value.condition).map((c) => c.treatment)
  );
  const sampleTypes = uniq(
    combos
      .filter((c) => c.condition === value.condition && c.treatment === value.treatment)
      .map((c) => c.sample_type)
  );

  /** Keep downstream selections valid when an upstream one changes. */
  function pick(key: keyof CohortFilters, v: string) {
    const next = { ...value, [key]: v };
    const ok = (f: CohortFilters) =>
      combos.some(
        (c) =>
          c.condition === f.condition &&
          c.treatment === f.treatment &&
          c.sample_type === f.sample_type
      );
    if (ok(next)) return onChange(next);

    const fallback = combos.find(
      (c) =>
        (key !== "condition" ? c.condition === next.condition : true) &&
        (key === "sample_type" ? c.treatment === next.treatment : true) &&
        c[key] === v
    );
    if (fallback)
      onChange({
        condition: fallback.condition,
        treatment: fallback.treatment,
        sample_type: fallback.sample_type,
      });
  }

  return (
    <div style={{ display: "flex", gap: "1rem", alignItems: "flex-end", flexWrap: "wrap" }}>
      {([
        ["condition", conditions],
        ["treatment", treatments],
        ["sample_type", sampleTypes],
      ] as const).map(([key, options]) => (
        <label key={key} style={{ display: "flex", flexDirection: "column", fontSize: 12 }}>
          <span style={{ color: "#666" }}>{key}</span>
          <select className="filter-select" value={value[key]} onChange={(e) => pick(key, e.target.value)}>
            {options.map((o) => (
              <option key={o} value={o}>{o}</option>
            ))}
          </select>
        </label>
      ))}

      {timepoints && onTimepointChange && (
        <label style={{ display: "flex", flexDirection: "column", fontSize: 12 }}>
          <span style={{ color: "#666" }}>timepoint</span>
          <select
            className="filter-select"
            value={timepoint === null ? "all" : String(timepoint)}
            onChange={(e) =>
              onTimepointChange(e.target.value === "all" ? null : Number(e.target.value))
            }
          >
            {timepoints.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
            <option value="all">all</option>
          </select>
        </label>
      )}

    </div>
  );
}

export { DEFAULTS, isDefault };