import { useState } from "react";
import { fetchCohortMean, fetchFacets } from "../api";
import type { FacetKey, MeanSelection } from "../types";
import { useFetch } from "../useFetch";

const FIELDS: FacetKey[] = [
  "condition", "treatment", "sample_type",
  "sex", "response", "population", "timepoint",
];

const EMPTY: MeanSelection = {
  condition: [], treatment: [], sample_type: [],
  sex: [], response: [], population: [], timepoint: [],
};

const isEmpty = (s: MeanSelection) => FIELDS.every((f) => s[f].length === 0);

export function MeanCalculator() {
  const [selection, setSelection] = useState<MeanSelection>(EMPTY);

  const facets = useFetch(() => fetchFacets(), []);
  const result = useFetch(() => fetchCohortMean(selection), [selection]);

  function toggle(field: FacetKey, value: string) {
    setSelection((s) => {
      const current = s[field];
      return {
        ...s,
        [field]: current.includes(value)
          ? current.filter((v) => v !== value)
          : [...current, value],
      };
    });
  }

  if (!facets.data) return <p>loading filters…</p>;

  return (
    <div style={{ marginTop: "2rem" }}>
      <div style={{ border: "2px solid #734f96", padding: "12px 8px" }}>
      {result.error && <p style={{ color: "crimson" }}>{result.error}</p>}
      {result.loading && <p>calculating…</p>}
      {result.data && (
        <>
          <div style={{
            display: "flex", gap: "1rem", alignItems: "baseline", flexWrap: "wrap",
            justifyContent: "center",
          }}>
            <div>
              <div style={{ fontSize: 12, color: "#666" }}>mean</div>
              <div style={{ background: "#e4cce0ff", padding: "8px 12px", fontSize: 15, fontWeight: 500, fontFamily: '"Menlo", var(--mono)' }}>
                {result.data.mean_count.toFixed(2)}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#666" }}>sd</div>
              <div style={{ background: "#e4cce0ff", padding: "8px 12px", fontSize: 15, fontFamily: '"Menlo", var(--mono)' }}>{result.data.sd.toFixed(2)}</div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#666" }}>median (IQR)</div>
              <div style={{ background: "#e4cce0ff", padding: "8px 12px", fontSize: 15, fontFamily: '"Menlo", var(--mono)' }}>
                {result.data.median.toFixed(2)}{" "}
                <span style={{ fontSize: 12, color: "#666" }}>
                  ({result.data.q1.toFixed(0)}–{result.data.q3.toFixed(0)})
                </span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#666" }}>95% CI on mean</div>
              <div style={{ background: "#e4cce0ff", padding: "8px 12px", fontSize: 15, fontFamily: '"Menlo", var(--mono)' }}>
                {result.data.ci_low === null || result.data.ci_high === null
                  ? "—"
                  : `${result.data.ci_low.toFixed(2)} – ${result.data.ci_high.toFixed(2)}`}
              </div>
            </div>
          </div>
          <p style={{ textAlign: "center", fontSize: 12, color: "#666", fontFamily: '"Menlo", var(--mono)' }}>
            n = {result.data.n_rows.toLocaleString()} rows ·{" "}
            {result.data.n_samples.toLocaleString()} samples ·{" "}
            {result.data.n_subjects.toLocaleString()} subjects
          </p>
        </>
      )}

      <div style={{ display: "flex", gap: "1.5rem", flexWrap: "wrap", margin: "0.75rem 0" }}>
        {FIELDS.map((field) => (
          <div key={field}>
            <div style={{ fontSize: 12, color: "#666", marginBottom: 4, fontWeight: 700 }}>{field}</div>
            {facets.data![field].map((raw) => {
              const value = String(raw);
              const checked = selection[field].includes(value);
              return (
                <label key={value} style={{ display: "block", fontSize: 13 }}>
                  <input
                    type="checkbox"
                    className="unit-checkbox"
                    style={{ marginRight: 3 }}
                    checked={checked}
                    onChange={() => toggle(field, value)}
                  />
                  {value}
                </label>
              );
            })}
          </div>
        ))}
      </div>
      </div>

      <p style={{ fontSize: 12, color: "#666" }}>
        Select any combination. Selecting nothing in a field means “all”.
      </p>

      <div style={{ marginBottom: "0.75rem" }}>
        <button
          className={`default-btn${isEmpty(selection) ? " is-default" : ""}`}
          onClick={() => setSelection(EMPTY)}
        >
          clear all
        </button>
      </div>
    </div>
  );
}