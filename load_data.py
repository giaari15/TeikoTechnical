import sqlite3
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent
CSV_PATH = ROOT / "cell-count.csv"
DB_PATH = ROOT / "cell_counts.db"
SCHEMA_PATH = ROOT / "schema.sql"

POPULATIONS = ("b_cell", "cd8_t_cell", "cd4_t_cell", "nk_cell", "monocyte")

SUBJECT_COLS = ["subject", "project", "condition", "age", "sex", "treatment", "response"]
SAMPLE_COLS = ["sample", "subject", "sample_type", "time_from_treatment_start"]

df = pd.read_csv(CSV_PATH)

subjects = df[SUBJECT_COLS].drop_duplicates()
samples = df[SAMPLE_COLS]
cell_counts = df.melt(
    id_vars="sample",
    value_vars=POPULATIONS,
    var_name="population",
    value_name="count",
)

if DB_PATH.exists():
    DB_PATH.unlink()

con = sqlite3.connect(DB_PATH)
con.execute("PRAGMA foreign_keys = ON")
con.executescript(SCHEMA_PATH.read_text())

with con:
    con.executemany(
        "INSERT INTO cell_count_types (population) VALUES (?)",
        [(p,) for p in POPULATIONS],
    )
    con.executemany(
        "INSERT INTO subjects VALUES (?,?,?,?,?,?,?)",
        subjects.itertuples(index=False, name=None),
    )
    con.executemany(
        "INSERT INTO samples VALUES (?,?,?,?)",
        samples.itertuples(index=False, name=None),
    )
    con.executemany(
        "INSERT INTO cell_counts VALUES (?,?,?)",
        cell_counts.itertuples(index=False, name=None),
    )

for table in ["subjects", "samples", "cell_count_types", "cell_counts"]:
    n = con.execute(f"SELECT COUNT(*) FROM {table}").fetchone()[0]
    print(f"  {table:18} {n:>6,} rows")

con.close()