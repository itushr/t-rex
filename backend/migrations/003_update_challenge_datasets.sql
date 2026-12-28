ALTER TABLE challenges
    ADD COLUMN IF NOT EXISTS test_datasets JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS datasets JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE challenges
    DROP COLUMN IF EXISTS dataset_keys,
    DROP COLUMN IF EXISTS test_dataset_key;
