-- Pick backfill, 2026-12-15. Daniel could not enter picks on 2026-12-10 because of a technical issue.
-- He is credited with the day's lowest score by copying the picks of a lowest scorer: Praneeth, 6/13
-- (tied with Amit). Games Daniel already has a pick for are left unchanged.
-- Applied to the remote D1 first with Amit's picks, then switched to Praneeth's by an UPDATE.
INSERT OR IGNORE INTO picks(user_id,game_id,team,updated)
SELECT d.id,p.game_id,p.team,1797393600000
FROM picks p
JOIN games g ON g.id=p.game_id AND g.day='2026-12-10'
JOIN users s ON s.id=p.user_id AND s.name='Praneeth'
JOIN users d ON d.name='Daniel';
