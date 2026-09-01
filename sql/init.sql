-- Judge0-clone database schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS submissions (
    id                       BIGSERIAL PRIMARY KEY,
    token                    UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),

    language_id              INTEGER NOT NULL,

    source_code              TEXT NOT NULL,
    stdin                    TEXT DEFAULT '',
    expected_output          TEXT,
    compiler_options         TEXT,
    command_line_arguments   TEXT,

    cpu_time_limit           NUMERIC NOT NULL,
    cpu_extra_time           NUMERIC NOT NULL,
    wall_time_limit          NUMERIC NOT NULL,
    memory_limit             INTEGER NOT NULL,
    stack_limit              INTEGER NOT NULL,
    max_processes_and_or_threads INTEGER NOT NULL,
    enable_network           BOOLEAN NOT NULL DEFAULT FALSE,
    redirect_stderr_to_stdout BOOLEAN NOT NULL DEFAULT FALSE,

    additional_files         BYTEA,
    callback_url             TEXT,

    status_id                INTEGER NOT NULL DEFAULT 1,

    stdout                   TEXT,
    stderr                   TEXT,
    compile_output           TEXT,
    message                  TEXT,
    exit_code                INTEGER,
    exit_signal              INTEGER,

    time                     NUMERIC,
    wall_time                NUMERIC,
    memory                   INTEGER,

    batch_id                 UUID,

    created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at                TIMESTAMPTZ,
    finished_at                TIMESTAMPTZ,

    callback_attempts        INTEGER NOT NULL DEFAULT 0,
    callback_delivered       BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE INDEX IF NOT EXISTS idx_submissions_token ON submissions (token);
CREATE INDEX IF NOT EXISTS idx_submissions_status ON submissions (status_id);
CREATE INDEX IF NOT EXISTS idx_submissions_created_at ON submissions (created_at);
CREATE INDEX IF NOT EXISTS idx_submissions_language_id ON submissions (language_id);
CREATE INDEX IF NOT EXISTS idx_submissions_batch_id ON submissions (batch_id);

CREATE TABLE IF NOT EXISTS api_keys (
    id            BIGSERIAL PRIMARY KEY,
    key_hash      TEXT NOT NULL UNIQUE,
    label         TEXT,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked       BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS project_runs (
    id                 UUID PRIMARY KEY,
    language_id        INTEGER NOT NULL,
    archive            BYTEA NOT NULL,
    setup_command      TEXT,
    build_command      TEXT,
    run_command        TEXT,
    working_directory  TEXT NOT NULL DEFAULT '.',
    stdin              TEXT NOT NULL DEFAULT '',
    enable_network     BOOLEAN NOT NULL DEFAULT FALSE,
    cpu_time_limit     NUMERIC NOT NULL,
    wall_time_limit    NUMERIC NOT NULL,
    memory_limit       INTEGER NOT NULL,
    max_processes      INTEGER NOT NULL,
    status             TEXT NOT NULL,
    build_output       TEXT,
    stdout             TEXT,
    stderr             TEXT,
    exit_code          INTEGER,
    time               NUMERIC,
    memory             INTEGER,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    started_at         TIMESTAMPTZ,
    finished_at        TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS idx_project_runs_status ON project_runs(status);
CREATE INDEX IF NOT EXISTS idx_project_runs_created_at ON project_runs(created_at);
