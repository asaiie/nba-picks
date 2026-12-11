-- Schedule addition, 2026-12-11. Source: ESPN NBA scoreboard. Apply ONCE (ALTER TABLE is not rerunnable).
-- The NBA Cup championship is pickable but does not count toward the regular season or accuracy.
-- games.counts=0 marks a game that is shown and picked but left out of standings.
ALTER TABLE games ADD COLUMN counts INTEGER NOT NULL DEFAULT 1;
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id,counts) VALUES('espn-401909456','BOS','SAS',1797037200000,'2026-12-11','401909456',0);
