-- =====================================================================
-- DATACarbu - Script 02 : chargement des données (POC = 1er semestre 2026)
-- Lit les CSV du dossier donnees/ avec \copy, nettoie en SQL, puis charge
-- les 17 tables. Rejouable : vide les tables avant de les remplir.
-- Usage (depuis la racine du projet) : psql -d datacarbu -f migrations/02_chargement.sql
-- Le compte-rendu limite le POC au 1er semestre : le fichier
-- releves_prix_juillet_decembre_2026.csv n'est donc PAS chargé ici.
-- =====================================================================
\set ON_ERROR_STOP on
\timing on
SET search_path TO datacarbu;

-- 0. Remise à zéro (les tables et les index restent) ------------------
TRUNCATE region, departement, commune, commune_rattachee, commune_code_postal,
         station, service, station_service, horaire_jour, creneau, fermeture,
         carburant, collecte_api, releve_prix, rupture, anomalie
         RESTART IDENTITY;

-- 1. Zone de transit : tout en texte, rien ne peut être refusé à la lecture
DROP SCHEMA IF EXISTS stg CASCADE;
CREATE SCHEMA stg;
CREATE TABLE stg.region      (code_region text, code_insee_chef_lieu text, type_nom_clair text, nom_majuscules text, nom_typographie_riche text, libelle text);
CREATE TABLE stg.departement (code_departement text, code_region text, code_insee_chef_lieu text, type_nom_clair text, nom_majuscules text, nom_typographie_riche text, libelle text);
CREATE TABLE stg.commune     (type_commune text, code_insee text, code_region text, code_departement text, code_collectivite_territoriale text,
                              code_arrondissement text, type_nom_clair text, nom_majuscules text, nom_typographie_riche text, libelle text,
                              code_canton text, code_insee_commune_parente text);
CREATE TABLE stg.population  (code_region text, nom_region text, code_departement text, code_arrondissement text, code_canton text, code_commune text,
                              nom_commune text, population_municipale text, population_comptee_a_part text, population_totale text, code_insee text);
CREATE TABLE stg.code_postal (code_insee text, nom_commune text, code_postal text, libelle_acheminement text, ligne_5 text);
CREATE TABLE stg.station     (id_station text, code_postal text, ville text, adresse text, latitude text, longitude text, type_voie text, automate_24h text);
CREATE TABLE stg.station_jan (station_id text, latitude_source text, longitude_source text, code_postal text, type_implantation text, adresse text, ville text,
                              automate_24_24 text, horaires text, services text, fermeture_type text, fermeture_debut text, fermeture_fin text,
                              latitude_wgs84 text, longitude_wgs84 text, statut_coordonnees text);
CREATE TABLE stg.rapprochement (station_id text, code_postal text, ville_source text, code_insee_commune text, code_insee_arrondissement text, methode_rapprochement text);
CREATE TABLE stg.anomalie    (anomalie text, station_id text, ligne_source text, champ text, valeur_source text, valeur_nettoyee text);
CREATE TABLE stg.service     (id_station text, service text);
CREATE TABLE stg.horaire     (id_station text, jour text, nom_jour text, ferme text, ouverture text, fermeture text);
CREATE TABLE stg.fermeture   (rn bigserial, id_station text, type text, debut text, fin text);
CREATE TABLE stg.rupture     (rn bigserial, id_station text, id_carburant text, debut text, fin text, type text);
CREATE TABLE stg.carburant   (id_carburant text, libelle text);
CREATE TABLE stg.releve      (rn bigserial, id_station text, id_carburant text, date_publication text, prix_euro_litre text, est_anomalie text, fichier text);

\echo '--- Lecture des CSV'
\copy stg.region        FROM 'donnees/regions_2026.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.departement   FROM 'donnees/departements_2026.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.commune       FROM 'donnees/communes_2026.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.population    FROM 'donnees/populations_communes.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.code_postal   FROM 'donnees/codes_postaux_laposte.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.station       FROM 'donnees/stations.csv' CSV HEADER DELIMITER ';' ENCODING 'UTF8'
\copy stg.station_jan   FROM 'donnees/janvier_stations.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.rapprochement FROM 'donnees/stations_communes_rapprochement.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.anomalie      FROM 'donnees/anomalies_detaillees.csv' CSV HEADER ENCODING 'UTF8'
\copy stg.service       FROM 'donnees/station_services.csv' CSV HEADER DELIMITER ';' ENCODING 'UTF8'
\copy stg.horaire       FROM 'donnees/horaires.csv' CSV HEADER DELIMITER ';' ENCODING 'UTF8'
\copy stg.fermeture(id_station,type,debut,fin) FROM 'donnees/fermetures.csv' CSV HEADER DELIMITER ';' ENCODING 'UTF8'
\copy stg.rupture(id_station,id_carburant,debut,fin,type) FROM 'donnees/ruptures.csv' CSV HEADER DELIMITER ';' ENCODING 'UTF8'
\copy stg.carburant     FROM 'donnees/carburants.csv' CSV HEADER DELIMITER ';' ENCODING 'UTF8'

\copy stg.releve(id_station,id_carburant,date_publication,prix_euro_litre,est_anomalie) FROM 'donnees/releves_prix_2026-01.csv' CSV HEADER DELIMITER ';'
UPDATE stg.releve SET fichier = 'releves_prix_2026-01.csv' WHERE fichier IS NULL;
\copy stg.releve(id_station,id_carburant,date_publication,prix_euro_litre,est_anomalie) FROM 'donnees/releves_prix_2026-02.csv' CSV HEADER DELIMITER ';'
UPDATE stg.releve SET fichier = 'releves_prix_2026-02.csv' WHERE fichier IS NULL;
\copy stg.releve(id_station,id_carburant,date_publication,prix_euro_litre,est_anomalie) FROM 'donnees/releves_prix_2026-03.csv' CSV HEADER DELIMITER ';'
UPDATE stg.releve SET fichier = 'releves_prix_2026-03.csv' WHERE fichier IS NULL;
\copy stg.releve(id_station,id_carburant,date_publication,prix_euro_litre,est_anomalie) FROM 'donnees/releves_prix_2026-04.csv' CSV HEADER DELIMITER ';'
UPDATE stg.releve SET fichier = 'releves_prix_2026-04.csv' WHERE fichier IS NULL;
\copy stg.releve(id_station,id_carburant,date_publication,prix_euro_litre,est_anomalie) FROM 'donnees/releves_prix_2026-05.csv' CSV HEADER DELIMITER ';'
UPDATE stg.releve SET fichier = 'releves_prix_2026-05.csv' WHERE fichier IS NULL;
\copy stg.releve(id_station,id_carburant,date_publication,prix_euro_litre,est_anomalie) FROM 'donnees/releves_prix_2026-06.csv' CSV HEADER DELIMITER ';'
UPDATE stg.releve SET fichier = 'releves_prix_2026-06.csv' WHERE fichier IS NULL;

-- 2. Référentiel géographique : une seule transaction, car les clés
--    "chef-lieu" (région/département -> commune) sont vérifiées au COMMIT
\echo '--- Référentiel géographique'
BEGIN;
INSERT INTO region (code_region, libelle, code_insee_chef_lieu)
SELECT code_region, libelle, code_insee_chef_lieu FROM stg.region;

INSERT INTO departement (code_departement, libelle, code_region, code_insee_chef_lieu)
SELECT code_departement, libelle, code_region, code_insee_chef_lieu FROM stg.departement;

INSERT INTO commune (code_insee, type_commune, libelle, code_departement)
SELECT code_insee, 'COM', libelle, code_departement FROM stg.commune WHERE type_commune = 'COM';

-- Arrondissements municipaux : département = 2 premiers chiffres s'il manque
INSERT INTO commune (code_insee, type_commune, libelle, code_departement, code_insee_parent)
SELECT code_insee, 'ARM', libelle, COALESCE(NULLIF(code_departement,''), left(code_insee,2)), code_insee_commune_parente
FROM stg.commune WHERE type_commune = 'ARM';

INSERT INTO commune_rattachee (code_insee, type_commune, libelle, code_insee_parent)
SELECT code_insee, type_commune, libelle, code_insee_commune_parente
FROM stg.commune WHERE type_commune IN ('COMD','COMA');
COMMIT;

-- Populations légales (communes et arrondissements municipaux)
UPDATE commune c
SET population_municipale     = p.population_municipale::integer,
    population_comptee_a_part = p.population_comptee_a_part::integer
FROM stg.population p
WHERE p.code_insee = c.code_insee;

INSERT INTO anomalie (code_anomalie, table_source, champ, valeur_source)
SELECT 'POPULATION_COMMUNE_INCONNUE', 'commune', 'code_insee', p.code_insee || ' ' || p.nom_commune
FROM stg.population p
WHERE NOT EXISTS (SELECT 1 FROM commune c WHERE c.code_insee = p.code_insee);

-- Codes postaux : une ancienne commune (déléguée ou associée) est ramenée à sa commune actuelle
INSERT INTO commune_code_postal (code_insee, code_postal)
SELECT DISTINCT COALESCE(c.code_insee, r.code_insee_parent), cp.code_postal
FROM stg.code_postal cp
LEFT JOIN commune c           ON c.code_insee = cp.code_insee
LEFT JOIN commune_rattachee r ON r.code_insee = cp.code_insee AND c.code_insee IS NULL
WHERE COALESCE(c.code_insee, r.code_insee_parent) IS NOT NULL;

INSERT INTO anomalie (code_anomalie, table_source, champ, valeur_source)
SELECT DISTINCT 'CODE_POSTAL_COMMUNE_INCONNUE', 'commune_code_postal', 'code_insee', cp.code_insee || ' ' || cp.code_postal
FROM stg.code_postal cp
WHERE NOT EXISTS (SELECT 1 FROM commune c WHERE c.code_insee = cp.code_insee)
  AND NOT EXISTS (SELECT 1 FROM commune_rattachee r WHERE r.code_insee = cp.code_insee);

-- 3. Stations, services, horaires, fermetures ----------------------------
\echo '--- Stations'
INSERT INTO carburant (carburant_id, libelle)
SELECT id_carburant::smallint, libelle FROM stg.carburant;

-- Station 13500010 : type « N » inattendu, ramené à « R » (route), hypothèse tracée dans ANOMALIE
INSERT INTO station (station_id, adresse, code_postal, code_insee, latitude, longitude,
                     statut_coordonnees, type_implantation, automate_24_24)
SELECT s.id_station::integer,
       NULLIF(btrim(s.adresse), ''),
       lpad(s.code_postal, 5, '0'),
       c.code_insee,
       NULLIF(s.latitude, '')::numeric,
       NULLIF(s.longitude, '')::numeric,
       CASE WHEN NULLIF(s.latitude,'') IS NULL OR NULLIF(s.longitude,'') IS NULL
                 THEN CASE WHEN j.statut_coordonnees = 'invalide' THEN 'invalide' ELSE 'manquante' END
            ELSE COALESCE(NULLIF(j.statut_coordonnees,''), 'standard') END,
       CASE WHEN s.type_voie = 'A' THEN 'A' ELSE 'R' END,
       s.automate_24h = '1'
FROM stg.station s
LEFT JOIN stg.station_jan j     ON j.station_id = s.id_station
LEFT JOIN stg.rapprochement r   ON r.station_id = s.id_station
LEFT JOIN commune c             ON c.code_insee = COALESCE(NULLIF(r.code_insee_arrondissement,''), NULLIF(r.code_insee_commune,''));

-- Anomalies de nettoyage déjà détectées sur les stations (coordonnées, textes, type)
INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source, valeur_nettoyee)
SELECT a.anomalie, a.station_id::integer, 'station', left(a.champ, 30), a.valeur_source, a.valeur_nettoyee
FROM stg.anomalie a
JOIN station s ON s.station_id = a.station_id::integer
WHERE a.anomalie LIKE 'COORDONNEES\_%' OR a.anomalie IN ('TEXTE_CORRIGE', 'TYPE_IMPLANTATION_INATTENDU');
UPDATE anomalie SET valeur_nettoyee = 'R' WHERE code_anomalie = 'TYPE_IMPLANTATION_INATTENDU' AND valeur_nettoyee IS NULL;

-- Rattachement des stations restantes à leur commune, par ordre de fiabilité.
-- Chaque méthode ne retient une commune que si elle est unique.
-- (a) code postal + nom de la ville, comparé aux noms de la base La Poste
CREATE TABLE stg.cp_nom AS
SELECT DISTINCT cp.code_postal, f_norm(n.nom) AS nom, COALESCE(c.code_insee, r.code_insee_parent) AS code_insee
FROM stg.code_postal cp
CROSS JOIN LATERAL (VALUES (cp.nom_commune), (cp.libelle_acheminement), (cp.ligne_5)) AS n(nom)
LEFT JOIN commune c           ON c.code_insee = cp.code_insee
LEFT JOIN commune_rattachee r ON r.code_insee = cp.code_insee AND c.code_insee IS NULL
WHERE n.nom IS NOT NULL AND COALESCE(c.code_insee, r.code_insee_parent) IS NOT NULL;

UPDATE station s SET code_insee = m.code_insee
FROM (SELECT t.id_station::integer AS station_id, min(n.code_insee) AS code_insee
      FROM stg.station t JOIN stg.cp_nom n
        ON n.code_postal = lpad(t.code_postal, 5, '0') AND n.nom = f_norm(t.ville)
      GROUP BY t.id_station HAVING count(DISTINCT n.code_insee) = 1) m
WHERE s.station_id = m.station_id AND s.code_insee IS NULL;

-- (b) code postal desservant une seule commune
UPDATE station s SET code_insee = m.code_insee
FROM (SELECT code_postal, min(code_insee) AS code_insee FROM commune_code_postal
      GROUP BY code_postal HAVING count(*) = 1) m
WHERE s.code_insee IS NULL AND s.code_postal = m.code_postal;

-- (c) nom de la ville dans le département déduit du code postal
UPDATE station s SET code_insee = m.code_insee
FROM (SELECT t.id_station::integer AS station_id, min(c.code_insee) AS code_insee
      FROM stg.station t JOIN commune c
        ON c.type_commune = 'COM' AND f_norm(c.libelle) = f_norm(t.ville)
       AND c.code_departement = CASE WHEN t.code_postal LIKE '97%' THEN left(t.code_postal, 3)
                                     WHEN t.code_postal LIKE '20%' THEN CASE WHEN t.code_postal::int < 20200 THEN '2A' ELSE '2B' END
                                     ELSE left(lpad(t.code_postal, 5, '0'), 2) END
      GROUP BY t.id_station HAVING count(DISTINCT c.code_insee) = 1) m
WHERE s.station_id = m.station_id AND s.code_insee IS NULL;

INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source)
SELECT 'STATION_COMMUNE_INTROUVABLE', station_id, 'station', 'code_insee', code_postal
FROM station WHERE code_insee IS NULL;

INSERT INTO service (libelle)
SELECT DISTINCT btrim(service) FROM stg.service WHERE btrim(service) <> '' ORDER BY 1;

INSERT INTO station_service (station_id, id_service)
SELECT DISTINCT s.id_station::integer, v.id_service
FROM stg.service s
JOIN service v  ON v.libelle = btrim(s.service)
JOIN station st ON st.station_id = s.id_station::integer;

INSERT INTO horaire_jour (station_id, no_jour, ferme)
SELECT DISTINCT h.id_station::integer, h.jour::smallint, h.ferme = '1'
FROM stg.horaire h JOIN station st ON st.station_id = h.id_station::integer;

-- Créneaux : seulement pour les jours ouverts (heures vides = ouvert sans horaires précisés)
INSERT INTO creneau (station_id, no_jour, num_creneau, heure_ouverture, heure_fermeture)
SELECT h.id_station::integer, h.jour::smallint,
       row_number() OVER (PARTITION BY h.id_station, h.jour ORDER BY h.ouverture NULLS FIRST)::smallint,
       replace(h.ouverture, '.', ':')::time, replace(h.fermeture, '.', ':')::time
FROM stg.horaire h JOIN station st ON st.station_id = h.id_station::integer
WHERE h.ferme = '0';

-- Jours déclarés fermés mais avec des heures (ex. 01.00-01.00) : heures ignorées, tracées
INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source)
SELECT 'CRENEAU_SUR_JOUR_FERME', h.id_station::integer, 'creneau', 'heure_ouverture',
       'jour=' || h.jour || ' ' || h.ouverture || '-' || h.fermeture
FROM stg.horaire h JOIN station st ON st.station_id = h.id_station::integer
WHERE h.ferme = '1' AND h.ouverture IS NOT NULL;

-- Fermetures : une seule ligne par (station, début), la première lue
CREATE VIEW stg.fermeture_k AS
SELECT rn, id_station::integer AS station_id, debut::timestamp AS debut, type, fin::timestamp AS fin,
       row_number() OVER (PARTITION BY id_station::integer, debut::timestamp ORDER BY rn) AS k
FROM stg.fermeture;

INSERT INTO fermeture (station_id, fermeture_debut, fermeture_type, fermeture_fin)
SELECT f.station_id, f.debut, f.type, f.fin
FROM stg.fermeture_k f JOIN station st USING (station_id) WHERE f.k = 1;

INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source, valeur_nettoyee)
SELECT 'FERMETURE_DOUBLON_CLE', f.station_id, 'fermeture', 'fermeture_debut',
       f.debut || ' fin=' || COALESCE(f.fin::text, ''), 'ligne ignorée'
FROM stg.fermeture_k f WHERE f.k > 1;

-- 4. Ruptures (début avant le 01/07/2026, dates cohérentes) ---------------
\echo '--- Ruptures'
INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source, valeur_nettoyee)
SELECT 'RUPTURE_DATE_INVALIDE', id_station::integer, 'rupture', 'rupture_debut',
       'debut=' || debut || ' fin=' || COALESCE(fin, ''), 'ligne ignorée'
FROM stg.rupture WHERE debut::timestamp < '1990-01-01';

CREATE VIEW stg.rupture_k AS
SELECT rn, id_station::integer AS station_id, id_carburant::smallint AS carburant_id, debut::timestamp AS debut,
       CASE WHEN fin::timestamp >= '1990-01-01' THEN fin::timestamp END AS fin,
       NULLIF(type, '') AS type,
       row_number() OVER (PARTITION BY id_station::integer, id_carburant::smallint, debut::timestamp ORDER BY rn) AS k
FROM stg.rupture
WHERE debut::timestamp >= '1990-01-01' AND debut::timestamp < '2026-07-01';

INSERT INTO rupture (station_id, carburant_id, rupture_debut, rupture_fin, rupture_type)
SELECT r.station_id, r.carburant_id, r.debut, CASE WHEN r.fin >= r.debut THEN r.fin END, r.type
FROM stg.rupture_k r JOIN station st USING (station_id) WHERE r.k = 1;

INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source, valeur_nettoyee)
SELECT 'RUPTURE_FIN_AVANT_DEBUT', station_id, 'rupture', 'rupture_fin',
       'debut=' || debut || ' fin=' || fin, 'fin vidée'
FROM stg.rupture_k WHERE k = 1 AND fin < debut;

INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source, valeur_nettoyee)
SELECT 'MEME_CLE_RUPTURE', station_id, 'rupture', 'rupture_debut',
       'carburant=' || carburant_id || ' debut=' || debut || ' fin=' || COALESCE(fin::text, ''), 'ligne ignorée'
FROM stg.rupture_k WHERE k > 1;

-- 5. Prix : une collecte par fichier lu, puis les relevés -------------------
\echo '--- Prix (plusieurs minutes)'
INSERT INTO collecte_api (source, url_appel, statut, nb_lignes_recues)
SELECT 'historique_xml', fichier, 'succes', count(*)
FROM stg.releve GROUP BY fichier ORDER BY fichier;

CREATE VIEW stg.releve_k AS
SELECT rn, fichier, id_station::integer AS station_id, id_carburant::smallint AS carburant_id,
       date_publication::timestamp AS date_publication, prix_euro_litre::numeric AS prix,
       row_number() OVER (PARTITION BY id_station::integer, id_carburant::smallint, date_publication::timestamp ORDER BY rn) AS k
FROM stg.releve;

INSERT INTO releve_prix (station_id, carburant_id, date_publication, prix_euro_litre, est_anomalie, id_collecte)
SELECT r.station_id, r.carburant_id, r.date_publication, r.prix, (r.prix <= 0 OR r.prix > 5), c.id_collecte
FROM stg.releve_k r JOIN collecte_api c ON c.url_appel = r.fichier
WHERE r.k = 1;

-- Même clé publiée deux fois : on garde la première valeur, l'écart est tracé
INSERT INTO anomalie (code_anomalie, station_id, table_source, champ, valeur_source, valeur_nettoyee)
SELECT 'MEME_CLE_PRIX_DIFFERENT', d.station_id, 'releve_prix', 'prix_euro_litre',
       'carburant=' || d.carburant_id || ' ' || d.date_publication || ' prix=' || d.prix || ' (gardé : ' || p.prix_euro_litre || ')',
       'ligne ignorée'
FROM stg.releve_k d
JOIN releve_prix p ON p.station_id = d.station_id AND p.carburant_id = d.carburant_id AND p.date_publication = d.date_publication
WHERE d.k > 1;

UPDATE collecte_api c
SET nb_lignes_inserees = (SELECT count(*) FROM releve_prix r WHERE r.id_collecte = c.id_collecte)
WHERE c.source = 'historique_xml';
UPDATE collecte_api
SET nb_lignes_ignorees = nb_lignes_recues - nb_lignes_inserees,
    statut = CASE WHEN nb_lignes_recues > nb_lignes_inserees THEN 'partiel' ELSE 'succes' END,
    date_fin = clock_timestamp()
WHERE source = 'historique_xml';

-- 6. Nettoyage ----------------------------------------------------------
DROP SCHEMA stg CASCADE;
ANALYZE;
\echo '--- Chargement terminé'
