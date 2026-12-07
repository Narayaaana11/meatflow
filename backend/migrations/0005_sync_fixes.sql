-- Additive schema improvements for livestock refund restoration, mortality audit tracking, and chicken API rate flags
ALTER TABLE transactions ADD COLUMN animal_ids_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE livestock ADD COLUMN mortality_reviewed INTEGER NOT NULL DEFAULT 0;

UPDATE livestock SET mortality_reviewed = 1 WHERE status = 'Audit Closed';
UPDATE market_rates
SET is_chicken_api = 1,
    data_status = CASE WHEN data_status = 'Manual' THEN 'API Ready' ELSE data_status END
WHERE LOWER(category) = 'chicken' AND is_chicken_api = 0;
