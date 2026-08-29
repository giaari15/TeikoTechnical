import sqlite3
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "outputs"
OUT.mkdir(exist_ok=True)
con = sqlite3.connect(ROOT / "cell_counts.db")

FILTER = """
    FROM samples s
    JOIN subjects su ON su.subject_id = s.subject_id
    WHERE su.condition  = 'melanoma'
      AND su.treatment  = 'miraclib'
      AND s.sample_type = 'PBMC'
      AND s.time_from_treatment_start = 0
"""

# 1
samples = pd.read_sql_query(
    """
    SELECT s.sample_id, s.subject_id, su.project, su.response, su.sex, su.age
    """ + FILTER + " ORDER BY s.sample_id",
    con,
)

# 2.1
by_project = pd.read_sql_query(
    "SELECT su.project, COUNT(*) AS n_samples" + FILTER + " GROUP BY su.project ORDER BY su.project",
    con,
)

# 2.2
by_response = pd.read_sql_query(
    "SELECT su.response, COUNT(DISTINCT su.subject_id) AS n_subjects"
    + FILTER + " GROUP BY su.response ORDER BY su.response",
    con,
)

# 2.3
by_sex = pd.read_sql_query(
    "SELECT su.sex, COUNT(DISTINCT su.subject_id) AS n_subjects"
    + FILTER + " GROUP BY su.sex ORDER BY su.sex",
    con,
)

con.close()

print(f"baseline samples: {len(samples)}  |  subjects: {samples.subject_id.nunique()}\n")
print(samples.head().to_string(index=False), "\n")
for name, table in [("samples per project", by_project),
                    ("subjects by response", by_response),
                    ("subjects by sex", by_sex)]:
    print(f"-- {name} --")
    print(table.to_string(index=False), "\n")
    table.to_csv(OUT / f"baseline_{name.replace(' ', '_')}.csv", index=False)