ALTER TABLE challenges
    ADD COLUMN IF NOT EXISTS play_count INTEGER NULL CHECK (play_count IS NULL OR play_count > 0),
    ADD COLUMN IF NOT EXISTS gameplay_time_limit INTEGER NULL CHECK (gameplay_time_limit IS NULL OR gameplay_time_limit > 0),
    ADD COLUMN IF NOT EXISTS training_time_limit INTEGER NULL CHECK (training_time_limit IS NULL OR training_time_limit > 0);
