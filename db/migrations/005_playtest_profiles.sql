BEGIN;
-- Private, session-owned aggregate. Every mutation locks this row and commits its
-- character, operation log and encounter changes together. Existing shared Lab
-- records are deliberately not assigned to an owner by their public alias.
CREATE TABLE IF NOT EXISTS playtest_profiles (
  id uuid PRIMARY KEY,
  revision bigint NOT NULL CHECK (revision >= 1),
  state jsonb NOT NULL CHECK (jsonb_typeof(state) = 'object'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((state->>'id')::uuid = id),
  CHECK ((state->>'revision')::bigint = revision),
  CHECK (jsonb_typeof(state->'characters') = 'array'),
  CHECK (jsonb_typeof(state->'operations') = 'array'),
  CHECK (jsonb_typeof(state->'encounters') = 'array')
);
COMMIT;
