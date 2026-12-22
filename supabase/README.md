# Supabase

This folder contains all database migrations and seed data for MietCheck Map.

## Applying migrations

For now, while we don't have the Supabase CLI set up, apply migrations
manually via the Supabase dashboard:

1. Open your Supabase project → **SQL Editor** → **+ New query**
2. Paste the contents of the next un-applied migration file
   from `migrations/` (in chronological order)
3. Click **Run**
4. Verify success in the Output panel

Each file opens with a comment that says why the change was needed.

## Where to start reading

| File | What it shows |
|---|---|
| `0001_initial_schema` | tables, foreign keys, check constraints, row level security |
| `0008_crowdsourced_rents` | writing only through a function, reading only approved rows |
| `0012_ortsteile_district_lookup` | point-in-polygon and nearest-neighbour search in one query |
| `0015_clean_district_slivers` | repairing geometry on write instead of in the map |
| `0016_crowdsourced_plausibility` | a rule enforced in the database, not only in the form |

`0010` created the table for the Mietspiegel 2024. It is no longer used: the
Mietspiegel now lives in the code (`src/lib/mietspiegel/`), where the worked
examples from the official brochures run as unit tests.
