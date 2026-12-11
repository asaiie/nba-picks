-- Award favorites, refreshed about daily from Kalshi by the Worker cron (server/favorites.js).
-- candidates is a JSON array of the top few [{name,prob}] for one award. Served with /api/state.
CREATE TABLE IF NOT EXISTS award_odds(category TEXT PRIMARY KEY,candidates TEXT NOT NULL,updated INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS version_award_odds_insert AFTER INSERT ON award_odds BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_award_odds_update AFTER UPDATE ON award_odds BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_award_odds_delete AFTER DELETE ON award_odds BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
