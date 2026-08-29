# Loblaw Bio: Teiko Teiknical, cell population analysis

Immune cell population analysis from a miraclib clinical trial: SQLite database,
responder vs non-responder statistics, and an interactive dashboard.

**Live dashboard:** _(link to be added)_

## Run it

```bash
make setup      # install Python + npm dependencies
make pipeline   # build the database, generate tables and plots -> outputs/
make dashboard  # start API (:8000) and dashboard (:5173)
```

Open <http://localhost:5173>. Run `make pipeline` before `make dashboard`.

Individually: `python load_data.py`, then `python scripts/summary.py` (Part 2),
`scripts/analysis.py` (Part 3), `scripts/subset.py` (Part 4). `load_data.py`
rebuilds the database from scratch each run.

`notebooks/planning.ipynb` holds the data profiling behind the schema — in
particular the check that subject-level attributes are constant within subject.

## Schema

```
subjects (3,500) -> samples (10,500) -> cell_counts (52,500) -> cell_count_types (5)
```

Subject-level attributes (`project, condition, age, sex, treatment, response`)
were verified constant within each subject before being normalised out.
`response` is `NULL` for the 474 healthy controls — not applicable, not missing.
`sample_type` and `time_from_treatment_start` belong to the sample.

`cell_counts` is long format with a composite key `(sample_id, population)`, so
duplicate measurements are impossible. `cell_count_types` is a lookup table
rather than a `CHECK` constraint because it can be joined against — that's what
allows auditing for *missing* sample × population rows, which a constraint
cannot do.

A `sample_frequencies` view computes Part 2's percentages once, shared by all
downstream queries. `PRAGMA foreign_keys = ON` is set per connection; SQLite
ignores foreign keys without it.

**Scaling.** Long format is the point: a sixth population is an `INSERT`, not an
`ALTER TABLE`, and no query changes. New attributes attach to `subjects` or
`samples` without touching counts. At 52,500 rows SQLite is comfortable; the
schema ports to Postgres essentially unchanged if volume or concurrent writes
demand it, since only the connection string changes.

## Statistics (Part 3)

**Unit of analysis is the subject, not the sample.** Each subject contributes
three timepoints, so testing 1,968 samples as independent would be
pseudoreplication. Two units are offered: subject means (timepoints averaged)
and baseline only — both n = 656.

Welch's t-test (variances are unequal for monocyte and cd8_t_cell by Levene's
test) with Benjamini-Hochberg FDR across the five populations.

**Result:** on subject means, `cd4_t_cell` is the only significant population
(q = 0.023, d = 0.22). At baseline, nothing is significant (all q > 0.84).

That contrast is the finding: the difference doesn't exist before treatment, so
cd4_t_cell is a pharmacodynamic marker, not a baseline predictor of response.
And d = 0.22 is a small effect — a population-level shift, not a classifier.

## Structure

```
load_data.py      Part 1 — CSV -> cell_counts.db
schema.sql        DDL, indexes, sample_frequencies view
api.py            FastAPI backend for the dashboard
scripts/          Parts 2-4 as standalone scripts (what `make pipeline` runs)
notebooks/        exploratory analysis behind the schema
outputs/          generated CSVs and PNGs
dashboard/        Vite + React + TypeScript + Plotly
```

| endpoint | purpose |
|---|---|
| `/api/summary` | Part 2 table, paginated |
| `/api/stats`, `/api/boxplot` | Part 3 results and raw points |
| `/api/baseline-cohort` | Part 4 counts by project, response, sex |
| `/api/filters`, `/api/facets` | valid dropdown options |
| `/api/cohort-mean` | mean, SD, median, IQR, 95% CI for any filter combination |

The dashboard defaults to the exam's cohort (melanoma, miraclib, PBMC, t = 0);
dropdowns allow any other valid combination. Only 10 of 18 possible
combinations exist in the data, and `/api/filters` prevents selecting the rest.

`api.py` duplicates the Welch + BH implementation from `scripts/analysis.py` so
the scripts run standalone without importing the server. **Keep them in sync.**