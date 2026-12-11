-- Current conference standings (all 15 seeds; the page shows 1-10), refreshed about daily from ESPN by the Worker cron
-- (server/standings.js). teams is a JSON array in seed order: [{team,wins,losses}]. Served with /api/state.
CREATE TABLE IF NOT EXISTS current_standings(conference TEXT PRIMARY KEY CHECK(conference IN ('east','west')),teams TEXT NOT NULL,updated INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS version_current_standings_insert AFTER INSERT ON current_standings BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_current_standings_update AFTER UPDATE ON current_standings BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
CREATE TRIGGER IF NOT EXISTS version_current_standings_delete AFTER DELETE ON current_standings BEGIN UPDATE state_version SET v=v+1 WHERE id=1; END;
