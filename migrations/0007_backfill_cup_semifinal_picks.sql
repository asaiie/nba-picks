-- Pick backfill, 2026-12-09. The Cup semifinals were added to the schedule only hours before tip-off
-- (0006), so every account is credited with BOS and SAS. Existing picks are left unchanged.
INSERT OR IGNORE INTO picks(user_id,game_id,team,updated) SELECT u.id,'espn-401937079','BOS',1796860800000 FROM users u;
INSERT OR IGNORE INTO picks(user_id,game_id,team,updated) SELECT u.id,'espn-401937080','SAS',1796860800000 FROM users u;
