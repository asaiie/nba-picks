-- Schedule correction, 2026-12-05. Source: ESPN NBA scoreboard (live schedule after NBA Cup group play).
-- IND@ATL and TOR@SAS were played 2026-12-02, not 12-03. Adds Cup quarterfinals and the 12/06-12/10 games
-- that were not in the August schedule release. Cup semifinals (TBD teams) and the Cup final (not counted) are not added.
UPDATE games SET tipoff=1796259600000,day='2026-12-02',provider_id='401910085',status='final',winner='IND',home_score=119,away_score=127,result_source='espn',result_updated=1796487893687 WHERE id='0022600336' AND day='2026-12-03' AND manual_result=0;
UPDATE games SET tipoff=1796259600000,day='2026-12-02',provider_id='401910088',status='final',winner='SAS',home_score=120,away_score=109,result_source='espn',result_updated=1796487893687 WHERE id='0022600339' AND day='2026-12-03' AND manual_result=0;
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,status,winner,home_score,away_score,result_source,result_updated,provider_id) VALUES('espn-401909450','ATL','PHI',1796428800000,'2026-12-04','final','ATL',107,98,'espn',1796487893687,'401909450');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,status,winner,home_score,away_score,result_source,result_updated,provider_id) VALUES('espn-401909451','DAL','SAS',1796437800000,'2026-12-04','final','SAS',122,129,'espn',1796487893687,'401909451');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401909452','DET','BOS',1796517000000,'2026-12-05','401909452');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401909453','POR','MEM',1796526000000,'2026-12-05','401909453');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937096','HOU','PHX',1796589000000,'2026-12-06','401937096');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937097','UTA','MIL',1796594400000,'2026-12-06','401937097');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937098','CLE','ORL',1796598000000,'2026-12-06','401937098');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937099','NYK','WAS',1796598000000,'2026-12-06','401937099');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937100','MIN','LAC',1796601600000,'2026-12-06','401937100');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937101','OKC','LAL',1796601600000,'2026-12-06','401937101');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937102','DEN','SAC',1796608800000,'2026-12-06','401937102');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937103','IND','MIA',1796688000000,'2026-12-07','401937103');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937104','TOR','CHA',1796689800000,'2026-12-07','401937104');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937105','CHI','BKN',1796691600000,'2026-12-07','401937105');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937106','NOP','GSW',1796691600000,'2026-12-07','401937106');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937107','CHA','NYK',1796947200000,'2026-12-10','401937107');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937108','ORL','CHI',1796947200000,'2026-12-10','401937108');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937109','WAS','IND',1796947200000,'2026-12-10','401937109');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937110','BKN','NOP',1796949000000,'2026-12-10','401937110');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937111','MIA','CLE',1796949000000,'2026-12-10','401937111');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937112','MIL','TOR',1796950800000,'2026-12-10','401937112');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937113','PHX','OKC',1796954400000,'2026-12-10','401937113');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937114','GSW','DEN',1796958000000,'2026-12-10','401937114');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937115','LAL','UTA',1796958000000,'2026-12-10','401937115');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937116','SAC','MIN',1796958000000,'2026-12-10','401937116');
INSERT OR IGNORE INTO games(id,home,away,tipoff,day,provider_id) VALUES('espn-401937117','LAC','HOU',1796959800000,'2026-12-10','401937117');
INSERT OR IGNORE INTO picks(user_id,game_id,team,updated) SELECT u.id,'espn-401909450','PHI',1796487893687 FROM users u;
INSERT OR IGNORE INTO picks(user_id,game_id,team,updated) SELECT u.id,'espn-401909451','SAS',1796487893687 FROM users u;
-- Correct tip-off times for 11 past games to ESPN's actual times.
UPDATE games SET tipoff=1792547400000 WHERE id='0022600003' AND day='2026-10-20';
UPDATE games SET tipoff=1792785600000 WHERE id='0022600099' AND day='2026-10-23';
UPDATE games SET tipoff=1792888200000 WHERE id='0022600107' AND day='2026-10-24';
UPDATE games SET tipoff=1793318400000 WHERE id='0022600144' AND day='2026-10-29';
UPDATE games SET tipoff=1794974400000 WHERE id='0022600256' AND day='2026-11-17';
UPDATE games SET tipoff=1794972600000 WHERE id='0022600257' AND day='2026-11-17';
UPDATE games SET tipoff=1795055400000 WHERE id='0022600266' AND day='2026-11-18';
UPDATE games SET tipoff=1795050000000 WHERE id='0022600267' AND day='2026-11-18';
UPDATE games SET tipoff=1795984200000 WHERE id='0022600305' AND day='2026-11-29';
UPDATE games SET tipoff=1796184000000 WHERE id='0022600325' AND day='2026-12-01';
UPDATE games SET tipoff=1796180400000 WHERE id='0022600326' AND day='2026-12-01';
