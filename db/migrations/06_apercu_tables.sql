-- =====================================================================
-- DATACarbu - Script 06 : aperçu de chaque table (8 premières lignes) et nombre de lignes
-- Écrit resultats/apercu_<table>.csv (sert aux captures) puis affiche les comptes à l'écran.
-- Usage (depuis la racine du projet) : psql -d datacarbu -f migrations/06_apercu_tables.sql
-- =====================================================================
\set ON_ERROR_STOP on
SET search_path TO datacarbu;
\pset format csv
\o resultats/apercu_region.csv
SELECT * FROM region ORDER BY 1 LIMIT 8;
\o resultats/apercu_departement.csv
SELECT * FROM departement ORDER BY 1 LIMIT 8;
\o resultats/apercu_commune.csv
SELECT * FROM commune ORDER BY 1 LIMIT 8;
\o resultats/apercu_commune_rattachee.csv
SELECT * FROM commune_rattachee ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_commune_code_postal.csv
SELECT * FROM commune_code_postal ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_station.csv
SELECT * FROM station ORDER BY 1 LIMIT 8;
\o resultats/apercu_service.csv
SELECT * FROM service ORDER BY 1 LIMIT 8;
\o resultats/apercu_station_service.csv
SELECT * FROM station_service ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_jour.csv
SELECT * FROM jour ORDER BY 1 LIMIT 8;
\o resultats/apercu_horaire_jour.csv
SELECT * FROM horaire_jour ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_creneau.csv
SELECT * FROM creneau ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_fermeture.csv
SELECT * FROM fermeture ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_carburant.csv
SELECT * FROM carburant ORDER BY 1 LIMIT 8;
\o resultats/apercu_collecte_api.csv
SELECT * FROM collecte_api ORDER BY 1 LIMIT 8;
\o resultats/apercu_releve_prix.csv
SELECT * FROM releve_prix ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_rupture.csv
SELECT * FROM rupture ORDER BY 1, 2 LIMIT 8;
\o resultats/apercu_anomalie.csv
SELECT * FROM anomalie ORDER BY 1 LIMIT 8;
\o
\pset format aligned
SELECT 'region' AS table_, COUNT(*) AS nb_lignes FROM region
UNION ALL SELECT 'departement', COUNT(*) FROM departement
UNION ALL SELECT 'commune', COUNT(*) FROM commune
UNION ALL SELECT 'commune_rattachee', COUNT(*) FROM commune_rattachee
UNION ALL SELECT 'commune_code_postal', COUNT(*) FROM commune_code_postal
UNION ALL SELECT 'station', COUNT(*) FROM station
UNION ALL SELECT 'service', COUNT(*) FROM service
UNION ALL SELECT 'station_service', COUNT(*) FROM station_service
UNION ALL SELECT 'jour', COUNT(*) FROM jour
UNION ALL SELECT 'horaire_jour', COUNT(*) FROM horaire_jour
UNION ALL SELECT 'creneau', COUNT(*) FROM creneau
UNION ALL SELECT 'fermeture', COUNT(*) FROM fermeture
UNION ALL SELECT 'carburant', COUNT(*) FROM carburant
UNION ALL SELECT 'collecte_api', COUNT(*) FROM collecte_api
UNION ALL SELECT 'releve_prix', COUNT(*) FROM releve_prix
UNION ALL SELECT 'rupture', COUNT(*) FROM rupture
UNION ALL SELECT 'anomalie', COUNT(*) FROM anomalie
;
