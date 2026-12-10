-- Cheap polling: a single-row version bumped by every write that changes /api/state.
-- The Worker reuses its cached state snapshot while the version is unchanged.
CREATE TABLE IF NOT EXISTS state_version(id INTEGER PRIMARY KEY CHECK(id=1),v INTEGER NOT NULL);
INSERT OR IGNORE INTO state_version VALUES(1,1);
-- Admin sync status reads the newest runs; avoid scanning all of sync_runs on every admin poll.
CREATE INDEX IF NOT EXISTS sync_runs_started ON sync_runs(started);
CREATE TRIGGER IF NOT EXISTS version_games_insert AFTER INSERT ON games BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_games_delete AFTER DELETE ON games BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_games_update AFTER UPDATE ON games BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_picks_insert AFTER INSERT ON picks BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_picks_delete AFTER DELETE ON picks BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_picks_update AFTER UPDATE ON picks BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_predictions_insert AFTER INSERT ON predictions BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_predictions_delete AFTER DELETE ON predictions BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_predictions_update AFTER UPDATE ON predictions BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_outcomes_insert AFTER INSERT ON outcomes BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_outcomes_delete AFTER DELETE ON outcomes BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_outcomes_update AFTER UPDATE ON outcomes BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_users_insert AFTER INSERT ON users BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_users_delete AFTER DELETE ON users BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_users_update AFTER UPDATE OF name ON users BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
