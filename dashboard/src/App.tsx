import { useEffect, useRef, useState } from "react";
import { BoxPlot } from "./components/BoxPlot";
import { DEFAULTS, FilterBar, isDefault } from "./components/FilterBar";
import { fetchBaselineCohort, fetchBoxplot, fetchFilters, fetchStats, fetchSummary } from "./api";
import type { CohortFilters, Unit } from "./types";
import { useFetch } from "./useFetch";
import { MeanCalculator } from "./components/MeanCalculator";

const MIN_PAGE_SIZE = 5;

export default function App() {
  const [page, setPage] = useState(1);
  const [sample, setSample] = useState("");
  const [unit, setUnit] = useState<Unit>("subject_means");
  const [sampleColExpanded, setSampleColExpanded] = useState(false);
  const [filters, setFilters] = useState<CohortFilters>(DEFAULTS);          // Part 3
  const [cohortFilters, setCohortFilters] = useState<CohortFilters>(DEFAULTS); // Part 4
  const [timepoint, setTimepoint] = useState<number | null>(0);
  const [pageSize, setPageSize] = useState(20);
  const scrollRef = useRef<HTMLDivElement>(null);

  const options = useFetch(() => fetchFilters(), []);
  const summary = useFetch(() => fetchSummary(page, pageSize, sample), [page, pageSize, sample]);
  const stats = useFetch(() => fetchStats(unit, filters), [unit, filters]);
  const box = useFetch(() => fetchBoxplot(unit, filters), [unit, filters]);
  const cohort = useFetch(() => fetchBaselineCohort(cohortFilters, timepoint), [cohortFilters, timepoint]);
  // Fill the panel with as many uniformly-spaced rows as fit, instead of
  // stretching a fixed row count to span the available height.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const recompute = () => {
      const row = el.querySelector("tbody tr");
      const rowHeight = row ? row.getBoundingClientRect().height : 0;
      if (!rowHeight) return;
      const n = Math.max(MIN_PAGE_SIZE, Math.floor(el.clientHeight / rowHeight) - 1);
      // Ignore +/-1 swings: sub-pixel row-height jitter from page to page
      // (different digit widths reflowing a column) sits right on a
      // rounding boundary and would otherwise ping-pong forever.
      setPageSize((prev) => (Math.abs(prev - n) <= 1 ? prev : n));
    };

    const observer = new ResizeObserver(recompute);
    // Wait for web fonts to finish loading first — measuring row height
    // before the font swaps in causes one extra, jarring recompute.
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) observer.observe(el);
    });
    return () => {
      cancelled = true;
      observer.disconnect();
    };
    // Re-run only when the table first mounts (summary.data flips from
    // null to non-null), not on every subsequent page fetch — otherwise
    // each pageSize-driven refetch retriggers this effect and the
    // remeasure/refetch cycle never settles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [summary.data != null]);

  const lastPage = summary.data ? Math.ceil(summary.data.total / pageSize) : 1;

  useEffect(() => {
    if (page > lastPage) setPage(lastPage);
  }, [lastPage, page]);
    const cohortLabel =
    `${cohortFilters.condition} · ${cohortFilters.treatment} · ${cohortFilters.sample_type} · ` +
    (timepoint === null ? "all timepoints" : `time_from_treatment_start = ${timepoint}`);

  return (
    <main style={{ maxWidth: 1400, margin: "0 auto", padding: "2rem 1rem" }}>
      <h1>Loblaw Bio Clinical Trial</h1>

      <div className="dashboard-grid">
      <section className="panel panel-part2">
        <h2>Cell Type Freqs</h2>
        <input
          className="sample-filter-input"
          placeholder="filter by sample id…"
          value={sample}
          onChange={(e) => { setSample(e.target.value); setPage(1); }}
        />
        {summary.error && <p style={{ color: "crimson" }}>{summary.error}</p>}
        {summary.loading && <p>loading…</p>}
        {summary.data && (
          <div className="freq-table-fill">
            <p style={{ fontFamily: '"Menlo", var(--mono)', fontSize: 16 }}>{summary.data.total.toLocaleString()} rows</p>
            <div className="freq-table-scroll" ref={scrollRef}>
              <table className="freq-table">
                <thead>
                  <tr>
                    <th className={sampleColExpanded ? "sample-col" : "sample-col collapsed"}>
                      id
                      <button
                        className="col-collapse-btn"
                        onClick={() => setSampleColExpanded((v) => !v)}
                        aria-label={sampleColExpanded ? "collapse sample column" : "expand sample column"}
                        aria-expanded={sampleColExpanded}
                      >
                        ▶
                      </button>
                    </th>
                    <th>total_count</th><th>population</th><th>count</th><th>percentage</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.data.rows.map((r) => (
                    <tr key={`${r.sample}-${r.population}`}>
                      <td className={sampleColExpanded ? "sample-col" : "sample-col collapsed"}>
                        {sampleColExpanded && r.sample}
                      </td>
                      <td>{r.total_count.toLocaleString()}</td>
                      <td>{r.population}</td>
                      <td>{r.count.toLocaleString()}</td>
                      <td>{r.percentage.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="page-nav-row">
              <button className="page-nav-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} aria-label="previous page">◀</button>
              <span> page {page} of {lastPage.toLocaleString()} </span>
              <button className="page-nav-btn" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)} aria-label="next page">▶</button>
            </div>
          </div>
        )}
      </section>

      <section className="panel panel-part3">
        <h2>
          Responders vs Non-responders
          <button
            className={`default-btn${isDefault(filters) ? " is-default" : ""}`}
            onClick={() => setFilters(DEFAULTS)}
          >
            default
          </button>
        </h2>
        <div className="part3-controls">
          {options.data && (
            <FilterBar combos={options.data.combinations} value={filters} onChange={setFilters} />
          )}

          <div className="unit-toggle">
            <label className="unit-toggle-item">
              <span className="filter-caption">all timepoints averaged</span>
              <span className="unit-toggle-control">
                <input type="checkbox" className="unit-checkbox" checked={unit === "subject_means"}
                       onChange={() => setUnit("subject_means")} />
                subject means
              </span>
            </label>
            <label className="unit-toggle-item">
              <span className="filter-caption">t = 0</span>
              <span className="unit-toggle-control">
                <input type="checkbox" className="unit-checkbox" checked={unit === "baseline"}
                       onChange={() => setUnit("baseline")} />
                baseline only
              </span>
            </label>
          </div>
        </div>

        {box.error && <p style={{ color: "crimson" }}>{box.error}</p>}
        {box.data && <BoxPlot points={box.data.points} />}

        {stats.error && <p style={{ color: "crimson" }}>{stats.error}</p>}
        {stats.data && (
          <>
            <div className="stats-table-wrap">
            <table className="stats-table">
              <thead>
                <tr>
                  <th>population</th><th>mean (resp)</th><th>mean (non)</th>
                  <th>difference</th><th>Cohen's d</th><th>t</th><th>p</th><th>q (BH)</th>
                </tr>
              </thead>
              <tbody>
                {stats.data.rows.map((r) => (
                  <tr key={r.population} style={{ fontWeight: r.significant ? 700 : 400 }}>
                    <td>{r.population}</td>
                    <td>{r.mean_responder.toFixed(2)}</td>
                    <td>{r.mean_non_responder.toFixed(2)}</td>
                    <td>{r.difference.toFixed(2)}</td>
                    <td>{r.cohens_d.toFixed(3)}</td>
                    <td>{r.t_stat.toFixed(2)}</td>
                    <td>{r.p_value.toExponential(2)}</td>
                    <td>{r.q_value.toFixed(4)}{r.significant ? " *" : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
            <p className="stats-note"><em>Note: {stats.data.test}. Bold = q &lt; 0.05.</em></p>
          </>
        )}
      </section>

      <section className="panel panel-part4">
        <h2>
          Subsets
          <button
            className={`default-btn${isDefault(cohortFilters) && timepoint === 0 ? " is-default" : ""}`}
            onClick={() => { setCohortFilters(DEFAULTS); setTimepoint(0); }}
          >
            default
          </button>
        </h2>
        {options.data && (
          <FilterBar
            combos={options.data.combinations}
            value={cohortFilters}
            onChange={setCohortFilters}
            timepoints={options.data.timepoints}
            timepoint={timepoint}
            onTimepointChange={setTimepoint}
          />
        )}
        <p className="cohort-label">{cohortLabel}</p>
        {cohort.error && <p style={{ color: "crimson" }}>{cohort.error}</p>}
        {cohort.data && (
          <>
            <div className="cohort-blocks">
              <div className="cohort-block">
                <h3>samples per project</h3>
                <ul>{cohort.data.by_project.map((r) => (
                  <li key={r.project}>{r.project}: {r.n_samples}</li>))}
                </ul>
              </div>
              <div className="cohort-block">
                <h3>subjects by response</h3>
                <ul>{cohort.data.by_response.map((r) => (
                  <li key={r.response}>{r.response}: {r.n_subjects}</li>))}
                </ul>
              </div>
              <div className="cohort-block">
                <h3>subjects by sex</h3>
                <ul>{cohort.data.by_sex.map((r) => (
                  <li key={r.sex}>{r.sex}: {r.n_subjects}</li>))}
                </ul>
              </div>
            </div>
            <p style={{ textAlign: "center", fontFamily: '"Menlo", var(--mono)', fontSize: 17, paddingTop: 12 }}>
              <strong>{cohort.data.n_samples}</strong> samples from{" "}
              <strong>{cohort.data.n_subjects}</strong> subjects
            </p>
          </>
        )}
        <MeanCalculator />
      </section>
      </div>
      <a
        href="https://github.com/giaari15"
        target="_blank"
        rel="noreferrer"
        className="github-handle"
      >
        @giaari15
      </a>
    </main>
  );
}