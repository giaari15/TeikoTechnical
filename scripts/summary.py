import sqlite3
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "cell_counts.db"

con = sqlite3.connect(DB_PATH)
summary = pd.read_sql_query(
    """
    SELECT sample, total_count, population, count, percentage
    FROM sample_frequencies
    ORDER BY sample, population
    """,
    con,
)
con.close()

summary.to_csv(ROOT / "summary_table.csv", index=False)
print(summary.head(20).to_string(index=False))