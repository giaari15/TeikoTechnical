PRAGMA foreign_keys = ON;

CREATE TABLE subjects (
    subject_id TEXT PRIMARY KEY,
    project    TEXT NOT NULL,
    condition  TEXT NOT NULL,
    age        INTEGER CHECK (age >= 0),
    sex        TEXT    CHECK (sex IN ('M','F')),
    treatment  TEXT    NOT NULL,
    response   TEXT    CHECK (response IN ('yes','no'))
);

CREATE TABLE samples (
    sample_id                 TEXT PRIMARY KEY,
    subject_id                TEXT NOT NULL REFERENCES subjects(subject_id) ON DELETE CASCADE,
    sample_type               TEXT NOT NULL CHECK (sample_type IN ('PBMC','WB')),
    time_from_treatment_start INTEGER
);

CREATE TABLE cell_count_types (
    population TEXT PRIMARY KEY
);

CREATE TABLE cell_counts (
    sample_id  TEXT    NOT NULL REFERENCES samples(sample_id) ON DELETE CASCADE,
    population TEXT NOT NULL REFERENCES cell_count_types(population),
    count      INTEGER NOT NULL CHECK (count >= 0),
    PRIMARY KEY (sample_id, population)
);

CREATE INDEX idx_samples_subject   ON samples(subject_id);
CREATE INDEX idx_samples_type_time ON samples(sample_type, time_from_treatment_start);
CREATE INDEX idx_counts_population ON cell_counts(population);

-- summary table built into sql
CREATE VIEW sample_frequencies AS
SELECT cc.sample_id                         AS sample,
       tot.total_count                      AS total_count,
       cc.population                        AS population,
       cc."count"                           AS count,
       100.0 * cc."count" / tot.total_count AS percentage
FROM cell_counts cc
JOIN (SELECT sample_id, SUM("count") AS total_count
      FROM cell_counts GROUP BY sample_id) tot
  ON tot.sample_id = cc.sample_id;