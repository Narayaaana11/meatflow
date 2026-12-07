-- Hybrid Live Market Pricing Engine: yield model, confidence/source tracking, and POS review config
ALTER TABLE market_rates ADD COLUMN base_product TEXT NOT NULL DEFAULT '';
ALTER TABLE market_rates ADD COLUMN yield_ratio REAL NOT NULL DEFAULT 1.0;
ALTER TABLE market_rates ADD COLUMN cut_offset REAL NOT NULL DEFAULT 0;
ALTER TABLE market_rates ADD COLUMN source_date TEXT NOT NULL DEFAULT '';
ALTER TABLE market_rates ADD COLUMN confidence TEXT NOT NULL DEFAULT 'Baseline';
ALTER TABLE market_rates ADD COLUMN pending_pos_review INTEGER NOT NULL DEFAULT 0;

ALTER TABLE shops ADD COLUMN pricing_config_json TEXT NOT NULL DEFAULT '{"autoApplyPos":false,"retailMarkup":0,"wholesaleMarkup":-15}';
