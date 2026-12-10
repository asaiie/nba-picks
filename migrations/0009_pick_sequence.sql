-- Incremental pick refresh. Apply ONCE (ALTER TABLE is not rerunnable).
-- Each pick write gets a strictly increasing seq; /api/state polls MAX(seq) through an index and,
-- when it moves, reads only picks with a higher seq instead of the whole table.
-- Picks no longer bump state_version on insert/update (a full reload); deletes still do.
ALTER TABLE picks ADD COLUMN seq INTEGER;
CREATE INDEX IF NOT EXISTS picks_seq ON picks(seq);
DROP TRIGGER IF EXISTS version_picks_insert;
DROP TRIGGER IF EXISTS version_picks_update;
-- The pick endpoint sets seq itself. These cover any other writer (migrations, console edits)
-- so no pick change can be missed by the incremental refresh.
CREATE TRIGGER IF NOT EXISTS picks_seq_insert AFTER INSERT ON picks WHEN NEW.seq IS NULL
BEGIN UPDATE picks SET seq=(SELECT COALESCE(MAX(seq),0)+1 FROM picks) WHERE rowid=NEW.rowid; END;
CREATE TRIGGER IF NOT EXISTS picks_seq_update AFTER UPDATE OF user_id,game_id,team,updated ON picks WHEN NEW.seq IS OLD.seq
BEGIN UPDATE picks SET seq=(SELECT COALESCE(MAX(seq),0)+1 FROM picks) WHERE rowid=NEW.rowid; END;
