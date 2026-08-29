import sqlite3
from pathlib import Path
from typing import Optional

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from scipy import stats
from statsmodels.stats.multitest import multipletests

ROOT = Path(__file__).resolve().parent
DB_PATH = ROOT / "cell_counts.db"

app = FastAPI(title="Loblaw Bio cell-count API")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "https://teikotechnical.onrender.com/"],
    allow_methods=["GET"],
    allow_headers=["*"],
)


def query(sql, params=()):
    con = sqlite3.connect(DB_PATH)
    try:
        return pd.read_sql_query(sql, con, params=params)
    finally:
        con.close()


# Cohort options for the dropdowns

@app.get("/api/filters")
def get_filters():
    """Valid condition/treatment/sample_type combinations, so the UI can't offer a dead selection."""
    combos = query("""
        SELECT su.condition, su.treatment, s.sample_type,
               SUM(CASE WHEN su.response IS NULL THEN 0 ELSE 1 END) > 0 AS has_response
        FROM samples s
        JOIN subjects su ON su.subject_id = s.subject_id
        GROUP BY su.condition, su.treatment, s.sample_type
        ORDER BY su.condition, su.treatment, s.sample_type
    """)
    combos["has_response"] = combos.has_response.astype(bool)
    timepoints = query(
        "SELECT DISTINCT time_from_treatment_start AS t FROM samples ORDER BY t"
    ).t.tolist()
    return {"combinations": combos.to_dict("records"),
            "timepoints": [int(t) for t in timepoints]}

# Part 2: Initial Analysis

@app.get("/api/summary")
def get_summary(
    sample: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
):
    where, params = "", {}
    if sample:
        where = "WHERE sample LIKE :sample"
        params["sample"] = f"%{sample}%"

    total = query(f"SELECT COUNT(*) AS n FROM sample_frequencies {where}", params).n[0]
    rows = query(
        f"""SELECT sample, total_count, population, count, percentage
            FROM sample_frequencies {where}
            ORDER BY sample, population
            LIMIT :limit OFFSET :offset""",
        {**params, "limit": page_size, "offset": (page - 1) * page_size},
    )
    return {"total": int(total), "page": page, "page_size": page_size,
            "rows": rows.to_dict("records")}


# Part 3: Statistical Analysis

COHORT_QUERY = """
    SELECT f.population, f.percentage, s.subject_id,
           s.time_from_treatment_start AS t, su.response
    FROM sample_frequencies f
    JOIN samples  s  ON s.sample_id  = f.sample
    JOIN subjects su ON su.subject_id = s.subject_id
    WHERE su.condition  = :condition
      AND su.treatment  = :treatment
      AND s.sample_type = :sample_type
      AND su.response IS NOT NULL
"""


def cohort_data(condition, treatment, sample_type, unit):
    d = query(COHORT_QUERY, {"condition": condition, "treatment": treatment,
                             "sample_type": sample_type})
    if d.empty:
        raise HTTPException(404, "no samples with response data match that cohort")
    if unit == "baseline":
        return d.loc[d.t == 0, ["subject_id", "response", "population", "percentage"]]
    return d.groupby(["subject_id", "response", "population"], as_index=False).percentage.mean()


@app.get("/api/stats")
def get_stats(unit: str = "subject_means", condition: str = "melanoma",
              treatment: str = "miraclib", sample_type: str = "PBMC"):
    data = cohort_data(condition, treatment, sample_type, unit)

    rows = []
    for pop in sorted(data.population.unique()):
        a = data.loc[(data.population == pop) & (data.response == "yes"), "percentage"]
        b = data.loc[(data.population == pop) & (data.response == "no"), "percentage"]
        t_stat, p_value = stats.ttest_ind(a, b, equal_var=False)
        pooled_sd = np.sqrt(
            (a.var(ddof=1) * (len(a) - 1) + b.var(ddof=1) * (len(b) - 1)) / (len(a) + len(b) - 2)
        )
        rows.append({
            "population": pop, "n_responder": len(a), "n_non_responder": len(b),
            "mean_responder": a.mean(), "mean_non_responder": b.mean(),
            "difference": a.mean() - b.mean(),
            "cohens_d": (a.mean() - b.mean()) / pooled_sd,
            "t_stat": t_stat, "p_value": p_value,
        })

    res = pd.DataFrame(rows)
    res["q_value"] = multipletests(res.p_value, method="fdr_bh")[1]
    res["significant"] = res.q_value < 0.05
    return {"unit": unit, "test": "Welch's t-test, Benjamini-Hochberg FDR",
            "rows": res.sort_values("p_value").to_dict("records")}


@app.get("/api/boxplot")
def get_boxplot(unit: str = "subject_means", condition: str = "melanoma",
                treatment: str = "miraclib", sample_type: str = "PBMC"):
    data = cohort_data(condition, treatment, sample_type, unit)
    return {"unit": unit, "points": data.to_dict("records")}


# Part 4: Subsets

BASELINE = """
    FROM samples s
    JOIN subjects su ON su.subject_id = s.subject_id
    WHERE su.condition  = :condition
      AND su.treatment  = :treatment
      AND s.sample_type = :sample_type
      AND s.time_from_treatment_start = 0
"""


COHORT_FILTER = """
    FROM samples s
    JOIN subjects su ON su.subject_id = s.subject_id
    WHERE su.condition  = :condition
      AND su.treatment  = :treatment
      AND s.sample_type = :sample_type
"""


@app.get("/api/baseline-cohort")
def get_baseline_cohort(condition: str = "melanoma", treatment: str = "miraclib",
                        sample_type: str = "PBMC", timepoint: str = "0"):
    """timepoint is "0"/"7"/"14", or the literal "all" for no timepoint filter."""
    p = {"condition": condition, "treatment": treatment, "sample_type": sample_type}
    BASELINE = COHORT_FILTER
    if timepoint != "all":
        try:
            p["timepoint"] = int(timepoint)
        except ValueError:
            raise HTTPException(422, f"timepoint must be an integer or 'all', got {timepoint!r}")
        BASELINE += "      AND s.time_from_treatment_start = :timepoint\n"
        p["timepoint"] = timepoint

    totals = query(
        f"SELECT COUNT(*) AS n_samples, COUNT(DISTINCT su.subject_id) AS n_subjects {BASELINE}", p
    ).iloc[0]
    return {
        "n_samples": int(totals.n_samples),
        "n_subjects": int(totals.n_subjects),
        "timepoint": timepoint,
        "by_project": query(
            f"SELECT su.project, COUNT(*) AS n_samples {BASELINE} GROUP BY su.project ORDER BY su.project", p
        ).to_dict("records"),
        "by_response": query(
            f"SELECT su.response, COUNT(DISTINCT su.subject_id) AS n_subjects {BASELINE} GROUP BY su.response ORDER BY su.response", p
        ).to_dict("records"),
        "by_sex": query(
            f"SELECT su.sex, COUNT(DISTINCT su.subject_id) AS n_subjects {BASELINE} GROUP BY su.sex ORDER BY su.sex", p
        ).to_dict("records"),
        "samples": query(
            f"SELECT s.sample_id, s.subject_id, su.project, su.response, su.sex, su.age {BASELINE} ORDER BY s.sample_id", p
        ).to_dict("records"),
    }

# Multi-select cohort mean

def in_clause(column, values, key, params):
    """Build `AND col IN (:key0, :key1, ...)`; empty/None means no filter."""
    if not values:
        return ""
    names = [f"{key}{i}" for i in range(len(values))]
    params.update(dict(zip(names, values)))
    return f"      AND {column} IN ({', '.join(':' + n for n in names)})\n"


@app.get("/api/cohort-mean")
def get_cohort_mean(
    condition: Optional[list[str]] = Query(None),
    treatment: Optional[list[str]] = Query(None),
    sample_type: Optional[list[str]] = Query(None),
    sex: Optional[list[str]] = Query(None),
    response: Optional[list[str]] = Query(None),
    population: Optional[list[str]] = Query(None),
    timepoint: Optional[list[int]] = Query(None),
):
    """Summary statistics for cell counts under any combination of filters."""
    params: dict = {}
    where = (
        in_clause("su.condition", condition, "cond", params)
        + in_clause("su.treatment", treatment, "tx", params)
        + in_clause("s.sample_type", sample_type, "st", params)
        + in_clause("su.sex", sex, "sex", params)
        + in_clause("su.response", response, "resp", params)
        + in_clause("f.population", population, "pop", params)
        + in_clause("s.time_from_treatment_start", timepoint, "tp", params)
    )

    d = query(
        f"""SELECT f."count" AS count, s.sample_id, s.subject_id
            FROM sample_frequencies f
            JOIN samples  s  ON s.sample_id  = f.sample
            JOIN subjects su ON su.subject_id = s.subject_id
            WHERE 1=1
{where}""",
        params,
    )

    if d.empty:
        raise HTTPException(404, "no rows match those filters")

    x = d["count"]
    n = len(x)
    mean, sd = float(x.mean()), float(x.std(ddof=1)) if n > 1 else 0.0

    # 95% CI on the mean (t-distribution; undefined for n=1)
    if n > 1:
        half = stats.t.ppf(0.975, n - 1) * sd / np.sqrt(n)
        ci_low, ci_high = mean - half, mean + half
    else:
        ci_low = ci_high = None

    return {
        "mean_count": mean,
        "sd": sd,
        "median": float(x.median()),
        "q1": float(x.quantile(0.25)),
        "q3": float(x.quantile(0.75)),
        "ci_low": ci_low,
        "ci_high": ci_high,
        "n_rows": n,
        "n_samples": int(d.sample_id.nunique()),
        "n_subjects": int(d.subject_id.nunique()),
    }

@app.get("/api/facets")
def get_facets():
    """Distinct values for every filterable field."""
    def vals(col, table):
        series = query(f"SELECT DISTINCT {col} AS v FROM {table} ORDER BY v").v
        return series[series.notna()].tolist()
    return {
        "condition": vals("condition", "subjects"),
        "treatment": vals("treatment", "subjects"),
        "sample_type": vals("sample_type", "samples"),
        "sex": vals("sex", "subjects"),
        "response": vals("response", "subjects"),
        "population": vals("population", "cell_count_types"),
        "timepoint": [int(t) for t in vals("time_from_treatment_start", "samples")],
    }

DIST = ROOT / "dashboard" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    def spa(full_path: str):
        """Any non-/api route returns index.html so client routing works."""
        return FileResponse(DIST / "index.html")