import sqlite3
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
import seaborn as sns
from scipy import stats
from statsmodels.stats.multitest import multipletests

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "cell_counts.db"
OUT = ROOT / "outputs"
OUT.mkdir(exist_ok=True)

QUERY = """
    SELECT f.sample, f.population, f.percentage, s.subject_id,
           s.time_from_treatment_start AS t, su.response
    FROM sample_frequencies f
    JOIN samples  s  ON s.sample_id  = f.sample
    JOIN subjects su ON su.subject_id = s.subject_id
    WHERE su.condition  = 'melanoma'
      AND su.treatment  = 'miraclib'
      AND s.sample_type = 'PBMC'
      AND su.response IS NOT NULL
"""

con = sqlite3.connect(DB_PATH)
d = pd.read_sql_query(QUERY, con)
con.close()

# subject means vs baselines
subject_means = d.groupby(["subject_id", "response", "population"], as_index=False).percentage.mean()
baseline = d.loc[d.t == 0, ["subject_id", "response", "population", "percentage"]]

# Welch's t-test + BH FDR correction
results = {}
for label, data in [("subject_means", subject_means), ("baseline", baseline)]:
    rows = []
    for pop in sorted(data.population.unique()):
        a = data.loc[(data.population == pop) & (data.response == "yes"), "percentage"]
        b = data.loc[(data.population == pop) & (data.response == "no"), "percentage"]
        t_stat, p_value = stats.ttest_ind(a, b, equal_var=False)
        pooled_sd = np.sqrt(
            (a.var(ddof=1) * (len(a) - 1) + b.var(ddof=1) * (len(b) - 1)) / (len(a) + len(b) - 2)
        )
        rows.append({
            "population": pop,
            "n_responder": len(a),
            "n_non_responder": len(b),
            "mean_responder": a.mean(),
            "mean_non_responder": b.mean(),
            "difference": a.mean() - b.mean(),
            "cohens_d": (a.mean() - b.mean()) / pooled_sd,
            "t_stat": t_stat,
            "p_value": p_value,
        })
    res = pd.DataFrame(rows)
    res["q_value"] = multipletests(res.p_value, method="fdr_bh")[1]
    res["significant"] = res.q_value < 0.05
    results[label] = res.sort_values("p_value").reset_index(drop=True)

# plots [make look better in dashboard]
for label, data in [("subject_means", subject_means), ("baseline", baseline)]:
    g = sns.catplot(
        data=data, x="response", y="percentage", col="population",
        kind="box", order=["yes", "no"], hue="response", legend=False,
        col_order=sorted(data.population.unique()), sharey=False,
    )
    g.set_axis_labels("responder", "relative frequency (%)")
    g.set_titles("{col_name}")
    g.figure.savefig(OUT / f"boxplot_{label}.png", dpi=140, bbox_inches="tight")
    plt.close(g.figure)

# report
for label, res in results.items():
    print(f"\n=== {label} ===")
    print(res.round(4).to_string(index=False))
    hits = res.loc[res.significant, "population"].tolist()
    print("significant (q < 0.05):", hits if hits else "none")
    res.to_csv(OUT / f"stats_{label}.csv", index=False)