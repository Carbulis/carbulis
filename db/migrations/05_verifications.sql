-- =====================================================================
-- DATACarbu - Script 05 : vérification de la base (étape 4 du mail d'Inès)
-- Nombre de lignes par table, absence de doublons, aucune clé étrangère orpheline.
-- Résultats affichés à l'écran et écrits en CSV dans resultats/.
-- Usage (depuis la racine du projet) : psql -d datacarbu -f migrations/05_verifications.sql
-- =====================================================================
\set ON_ERROR_STOP on
SET search_path TO datacarbu;

-- 1. Nombre de lignes par table
CREATE TEMP VIEW v_nb_lignes AS
SELECT 'region' AS table_, COUNT(*) AS nb_lignes FROM region
UNION ALL SELECT 'departement',         COUNT(*) FROM departement
UNION ALL SELECT 'commune',             COUNT(*) FROM commune
UNION ALL SELECT 'commune_rattachee',   COUNT(*) FROM commune_rattachee
UNION ALL SELECT 'commune_code_postal', COUNT(*) FROM commune_code_postal
UNION ALL SELECT 'station',             COUNT(*) FROM station
UNION ALL SELECT 'service',             COUNT(*) FROM service
UNION ALL SELECT 'station_service',     COUNT(*) FROM station_service
UNION ALL SELECT 'jour',                COUNT(*) FROM jour
UNION ALL SELECT 'horaire_jour',        COUNT(*) FROM horaire_jour
UNION ALL SELECT 'creneau',             COUNT(*) FROM creneau
UNION ALL SELECT 'fermeture',           COUNT(*) FROM fermeture
UNION ALL SELECT 'carburant',           COUNT(*) FROM carburant
UNION ALL SELECT 'collecte_api',        COUNT(*) FROM collecte_api
UNION ALL SELECT 'releve_prix',         COUNT(*) FROM releve_prix
UNION ALL SELECT 'rupture',             COUNT(*) FROM rupture
UNION ALL SELECT 'anomalie',            COUNT(*) FROM anomalie;
SELECT * FROM v_nb_lignes;
\pset format csv
\o resultats/v01_nb_lignes.csv
SELECT * FROM v_nb_lignes;
\o

-- 2. Doublons : impossibles grâce aux clés primaires, mais vérifiés explicitement (0 attendu)
CREATE TEMP VIEW v_doublons AS
SELECT 'releve_prix' AS table_, COUNT(*) AS nb_doublons FROM
  (SELECT 1 FROM releve_prix GROUP BY station_id, carburant_id, date_publication HAVING COUNT(*) > 1) d
UNION ALL SELECT 'rupture', COUNT(*) FROM
  (SELECT 1 FROM rupture GROUP BY station_id, carburant_id, rupture_debut HAVING COUNT(*) > 1) d
UNION ALL SELECT 'fermeture', COUNT(*) FROM
  (SELECT 1 FROM fermeture GROUP BY station_id, fermeture_debut HAVING COUNT(*) > 1) d
UNION ALL SELECT 'station', COUNT(*) FROM
  (SELECT 1 FROM station GROUP BY station_id HAVING COUNT(*) > 1) d
UNION ALL SELECT 'commune_code_postal', COUNT(*) FROM
  (SELECT 1 FROM commune_code_postal GROUP BY code_insee, code_postal HAVING COUNT(*) > 1) d;
\pset format aligned
SELECT * FROM v_doublons;
\pset format csv
\o resultats/v02_doublons.csv
SELECT * FROM v_doublons;
\o

-- 3. Clés étrangères orphelines (0 attendu pour chaque ligne)
CREATE TEMP VIEW v_orphelins AS
SELECT 'releve_prix -> station'  AS controle, COUNT(*) AS nb_orphelins FROM releve_prix r WHERE NOT EXISTS (SELECT 1 FROM station s WHERE s.station_id = r.station_id)
UNION ALL SELECT 'releve_prix -> carburant', COUNT(*) FROM releve_prix r WHERE NOT EXISTS (SELECT 1 FROM carburant c WHERE c.carburant_id = r.carburant_id)
UNION ALL SELECT 'releve_prix -> collecte_api', COUNT(*) FROM releve_prix r WHERE NOT EXISTS (SELECT 1 FROM collecte_api c WHERE c.id_collecte = r.id_collecte)
UNION ALL SELECT 'rupture -> station', COUNT(*) FROM rupture r WHERE NOT EXISTS (SELECT 1 FROM station s WHERE s.station_id = r.station_id)
UNION ALL SELECT 'rupture -> carburant', COUNT(*) FROM rupture r WHERE NOT EXISTS (SELECT 1 FROM carburant c WHERE c.carburant_id = r.carburant_id)
UNION ALL SELECT 'fermeture -> station', COUNT(*) FROM fermeture f WHERE NOT EXISTS (SELECT 1 FROM station s WHERE s.station_id = f.station_id)
UNION ALL SELECT 'creneau -> horaire_jour', COUNT(*) FROM creneau c WHERE NOT EXISTS (SELECT 1 FROM horaire_jour h WHERE h.station_id = c.station_id AND h.no_jour = c.no_jour)
UNION ALL SELECT 'horaire_jour -> station', COUNT(*) FROM horaire_jour h WHERE NOT EXISTS (SELECT 1 FROM station s WHERE s.station_id = h.station_id)
UNION ALL SELECT 'station_service -> station', COUNT(*) FROM station_service x WHERE NOT EXISTS (SELECT 1 FROM station s WHERE s.station_id = x.station_id)
UNION ALL SELECT 'station_service -> service', COUNT(*) FROM station_service x WHERE NOT EXISTS (SELECT 1 FROM service s WHERE s.id_service = x.id_service)
UNION ALL SELECT 'station -> commune (code renseigné)', COUNT(*) FROM station s WHERE s.code_insee IS NOT NULL AND NOT EXISTS (SELECT 1 FROM commune c WHERE c.code_insee = s.code_insee)
UNION ALL SELECT 'commune -> departement', COUNT(*) FROM commune c WHERE NOT EXISTS (SELECT 1 FROM departement d WHERE d.code_departement = c.code_departement)
UNION ALL SELECT 'departement -> region', COUNT(*) FROM departement d WHERE NOT EXISTS (SELECT 1 FROM region r WHERE r.code_region = d.code_region)
UNION ALL SELECT 'commune_rattachee -> commune', COUNT(*) FROM commune_rattachee x WHERE NOT EXISTS (SELECT 1 FROM commune c WHERE c.code_insee = x.code_insee_parent)
UNION ALL SELECT 'commune_code_postal -> commune', COUNT(*) FROM commune_code_postal x WHERE NOT EXISTS (SELECT 1 FROM commune c WHERE c.code_insee = x.code_insee);
\pset format aligned
SELECT * FROM v_orphelins;
\pset format csv
\o resultats/v03_orphelins.csv
SELECT * FROM v_orphelins;
\o

-- 4. Points de qualité à connaître (informations, pas des erreurs)
CREATE TEMP VIEW v_qualite AS
SELECT 'stations sans commune rattachée' AS indicateur, COUNT(*)::text AS valeur FROM station WHERE code_insee IS NULL
UNION ALL SELECT 'prix signalés en anomalie (est_anomalie)', COUNT(*)::text FROM releve_prix WHERE est_anomalie
UNION ALL SELECT 'communes sans population', COUNT(*)::text FROM commune WHERE population_municipale IS NULL
UNION ALL SELECT 'première date de prix', MIN(date_publication)::text FROM releve_prix
UNION ALL SELECT 'dernière date de prix', MAX(date_publication)::text FROM releve_prix
UNION ALL SELECT 'anomalies tracées', COUNT(*)::text FROM anomalie;
\pset format aligned
SELECT * FROM v_qualite;
\pset format csv
\o resultats/v04_qualite.csv
SELECT * FROM v_qualite;
\o
\pset format aligned
