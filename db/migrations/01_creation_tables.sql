-- =====================================================================
-- DATACarbu - Script 01 : création des 17 tables (PostgreSQL 15+)
-- Traduit le MCD et le dictionnaire de données du groupe (17 tables).
-- Rejouable : supprime puis recrée le schéma "datacarbu" (données comprises).
-- Usage : psql -d datacarbu -f migrations/01_creation_tables.sql
-- =====================================================================
\set ON_ERROR_STOP on

DROP SCHEMA IF EXISTS datacarbu CASCADE;
CREATE SCHEMA datacarbu;
SET search_path TO datacarbu;

-- ---------------------------------------------------------------------
-- 1. Référentiel géographique (INSEE, COG 2026)
-- ---------------------------------------------------------------------
-- Les clés étrangères "chef-lieu" forment un cycle avec COMMUNE
-- (région -> commune -> département -> région) : elles sont DIFFÉRÉES,
-- donc vérifiées à la fin de la transaction de chargement.
CREATE TABLE region (
    code_region          CHAR(2)      PRIMARY KEY,
    libelle              VARCHAR(50)  NOT NULL,
    code_insee_chef_lieu CHAR(5)      NOT NULL
);

CREATE TABLE departement (
    code_departement     VARCHAR(3)   PRIMARY KEY,
    libelle              VARCHAR(50)  NOT NULL,
    code_region          CHAR(2)      NOT NULL REFERENCES region (code_region),
    code_insee_chef_lieu CHAR(5)      NOT NULL,
    CONSTRAINT ck_departement_code CHECK (code_departement ~ '^([0-9]{2}|2[AB]|97[1-6])$')
);

-- COMMUNE : communes (COM) et arrondissements municipaux (ARM) de Paris, Lyon, Marseille.
-- La population (recensement) est portée par la commune : une seule année de référence.
CREATE TABLE commune (
    code_insee                CHAR(5)      PRIMARY KEY,
    type_commune              VARCHAR(4)   NOT NULL CHECK (type_commune IN ('COM','ARM')),
    libelle                   VARCHAR(50)  NOT NULL,
    code_departement          VARCHAR(3)   NOT NULL REFERENCES departement (code_departement),
    population_municipale     INTEGER      CHECK (population_municipale >= 0),
    population_comptee_a_part INTEGER      CHECK (population_comptee_a_part >= 0),
    code_insee_parent         CHAR(5)      REFERENCES commune (code_insee),
    CONSTRAINT ck_commune_code   CHECK (code_insee ~ '^([0-9]{5}|2[AB][0-9]{3})$'),
    -- un ARM a toujours une commune parente, une COM n'en a jamais
    CONSTRAINT ck_commune_parent CHECK ((type_commune = 'ARM') = (code_insee_parent IS NOT NULL))
);

ALTER TABLE region      ADD CONSTRAINT fk_region_chef_lieu
    FOREIGN KEY (code_insee_chef_lieu) REFERENCES commune (code_insee) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE departement ADD CONSTRAINT fk_departement_chef_lieu
    FOREIGN KEY (code_insee_chef_lieu) REFERENCES commune (code_insee) DEFERRABLE INITIALLY DEFERRED;

-- Communes déléguées (COMD) et associées (COMA) : leur code INSEE peut être celui
-- d'une commune existante, d'où la clé (code_insee, type_commune).
CREATE TABLE commune_rattachee (
    code_insee         CHAR(5)     NOT NULL,
    type_commune       VARCHAR(4)  NOT NULL CHECK (type_commune IN ('COMD','COMA')),
    libelle            VARCHAR(50) NOT NULL,
    code_insee_parent  CHAR(5)     NOT NULL REFERENCES commune (code_insee),
    PRIMARY KEY (code_insee, type_commune)
);

-- Association (n,n) entre commune et code postal (base La Poste)
CREATE TABLE commune_code_postal (
    code_insee   CHAR(5) NOT NULL REFERENCES commune (code_insee),
    code_postal  CHAR(5) NOT NULL CHECK (code_postal ~ '^[0-9]{5}$'),
    PRIMARY KEY (code_insee, code_postal)
);

-- ---------------------------------------------------------------------
-- 2. Stations et leurs caractéristiques
-- ---------------------------------------------------------------------
CREATE TABLE station (
    station_id         INTEGER       PRIMARY KEY,            -- identifiant officiel du ministère
    adresse            VARCHAR(100),
    code_postal        CHAR(5)       NOT NULL CHECK (code_postal ~ '^[0-9]{5}$'),  -- déclaré par le gérant
    code_insee         CHAR(5)       REFERENCES commune (code_insee),              -- NULL si commune introuvable
    latitude           NUMERIC(9,7)  CHECK (latitude  BETWEEN -90  AND 90),
    longitude          NUMERIC(10,7) CHECK (longitude BETWEEN -180 AND 180),
    statut_coordonnees VARCHAR(20)   NOT NULL
                       CHECK (statut_coordonnees IN ('standard','inversee','inversee_en_degres','manquante','invalide')),
    type_implantation  CHAR(1)       NOT NULL CHECK (type_implantation IN ('R','A')),
    automate_24_24     BOOLEAN       NOT NULL DEFAULT FALSE
);

CREATE TABLE service (
    id_service  SMALLINT    GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    libelle     VARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE station_service (
    station_id  INTEGER  NOT NULL REFERENCES station (station_id) ON DELETE CASCADE,
    id_service  SMALLINT NOT NULL REFERENCES service (id_service),
    PRIMARY KEY (station_id, id_service)
);

CREATE TABLE jour (
    no_jour   SMALLINT   PRIMARY KEY CHECK (no_jour BETWEEN 1 AND 7),   -- 1 = lundi ... 7 = dimanche
    nom_jour  VARCHAR(8) NOT NULL UNIQUE
);

-- Association porteuse "ouvrir le" : station x jour
CREATE TABLE horaire_jour (
    station_id  INTEGER  NOT NULL REFERENCES station (station_id) ON DELETE CASCADE,
    no_jour     SMALLINT NOT NULL REFERENCES jour (no_jour),
    ferme       BOOLEAN  NOT NULL,
    PRIMARY KEY (station_id, no_jour)
);

-- Un créneau n'existe que pour un jour déjà décrit (clé étrangère composée).
-- Heures vides = jour ouvert sans horaires précisés. Une fermeture après minuit
-- (heure_fermeture < heure_ouverture) est possible : aucun CHECK d'ordre.
CREATE TABLE creneau (
    station_id       INTEGER  NOT NULL,
    no_jour          SMALLINT NOT NULL,
    num_creneau      SMALLINT NOT NULL CHECK (num_creneau BETWEEN 1 AND 2),
    heure_ouverture  TIME,
    heure_fermeture  TIME,
    PRIMARY KEY (station_id, no_jour, num_creneau),
    FOREIGN KEY (station_id, no_jour) REFERENCES horaire_jour (station_id, no_jour) ON DELETE CASCADE
);

CREATE TABLE fermeture (
    station_id       INTEGER   NOT NULL REFERENCES station (station_id) ON DELETE CASCADE,
    fermeture_debut  TIMESTAMP NOT NULL,
    fermeture_type   CHAR(1)   NOT NULL CHECK (fermeture_type IN ('T','D')),   -- temporaire / définitive
    fermeture_fin    TIMESTAMP,
    PRIMARY KEY (station_id, fermeture_debut),
    CONSTRAINT ck_fermeture_dates CHECK (fermeture_fin IS NULL OR fermeture_fin >= fermeture_debut)
);

-- ---------------------------------------------------------------------
-- 3. Prix, ruptures, collecte
-- ---------------------------------------------------------------------
CREATE TABLE carburant (
    carburant_id  SMALLINT    PRIMARY KEY,           -- identifiant du ministère (1 à 6)
    libelle       VARCHAR(10) NOT NULL UNIQUE
);

-- Journal des collectes : chargement de l'historique ou appel d'API (une ligne par exécution)
CREATE TABLE collecte_api (
    id_collecte         BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    source              VARCHAR(50)  NOT NULL,
    url_appel           VARCHAR(255),
    date_debut          TIMESTAMPTZ  NOT NULL DEFAULT now(),
    date_fin            TIMESTAMPTZ,
    code_http           SMALLINT     CHECK (code_http BETWEEN 100 AND 599),
    statut              VARCHAR(10)  NOT NULL CHECK (statut IN ('succes','partiel','echec')),
    nb_lignes_recues    INTEGER      NOT NULL DEFAULT 0 CHECK (nb_lignes_recues   >= 0),
    nb_lignes_inserees  INTEGER      NOT NULL DEFAULT 0 CHECK (nb_lignes_inserees >= 0),
    nb_lignes_ignorees  INTEGER      NOT NULL DEFAULT 0 CHECK (nb_lignes_ignorees >= 0),
    message_erreur      TEXT,
    CONSTRAINT ck_collecte_compteurs CHECK (nb_lignes_inserees + nb_lignes_ignorees <= nb_lignes_recues),
    CONSTRAINT ck_collecte_dates     CHECK (date_fin IS NULL OR date_fin >= date_debut)
);

-- Clé naturelle (station, carburant, date de publication) : INSERT seulement, jamais d'UPDATE.
CREATE TABLE releve_prix (
    station_id        INTEGER      NOT NULL REFERENCES station (station_id),
    carburant_id      SMALLINT     NOT NULL REFERENCES carburant (carburant_id),
    date_publication  TIMESTAMP    NOT NULL,
    prix_euro_litre   NUMERIC(5,3) NOT NULL,
    est_anomalie      BOOLEAN      NOT NULL DEFAULT FALSE,   -- TRUE si prix <= 0 ou > 5 EUR/L
    id_collecte       BIGINT       NOT NULL REFERENCES collecte_api (id_collecte),
    PRIMARY KEY (station_id, carburant_id, date_publication)
);

CREATE TABLE rupture (
    station_id     INTEGER     NOT NULL REFERENCES station (station_id),
    carburant_id   SMALLINT    NOT NULL REFERENCES carburant (carburant_id),
    rupture_debut  TIMESTAMP   NOT NULL,
    rupture_fin    TIMESTAMP,                                  -- NULL = rupture en cours
    rupture_type   VARCHAR(10) CHECK (rupture_type IN ('temporaire','definitive')),
    PRIMARY KEY (station_id, carburant_id, rupture_debut),
    CONSTRAINT ck_rupture_dates CHECK (rupture_fin IS NULL OR rupture_fin >= rupture_debut)
);

-- Journal des anomalies détectées et corrigées avant ou pendant le chargement
CREATE TABLE anomalie (
    id_anomalie      BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    code_anomalie    VARCHAR(30)  NOT NULL,
    station_id       INTEGER      REFERENCES station (station_id) ON DELETE SET NULL,
    table_source     VARCHAR(30)  NOT NULL,
    champ            VARCHAR(30)  NOT NULL,
    valeur_source    TEXT,
    valeur_nettoyee  TEXT,
    date_detection   TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------
-- 4. Index sur les colonnes les plus interrogées
-- ---------------------------------------------------------------------
-- (la clé primaire de releve_prix sert déjà les recherches par station et carburant)
CREATE INDEX ix_releve_carburant_date ON releve_prix (carburant_id, date_publication);
CREATE INDEX ix_station_commune       ON station (code_insee);
CREATE INDEX ix_station_cp            ON station (code_postal);
CREATE INDEX ix_station_type          ON station (type_implantation);
CREATE INDEX ix_commune_departement   ON commune (code_departement);
CREATE INDEX ix_commune_parent        ON commune (code_insee_parent);
CREATE INDEX ix_departement_region    ON departement (code_region);
CREATE INDEX ix_commune_cp_cp         ON commune_code_postal (code_postal);
CREATE INDEX ix_station_service_svc   ON station_service (id_service);
CREATE INDEX ix_rupture_carburant     ON rupture (carburant_id, rupture_debut);
CREATE INDEX ix_anomalie_station      ON anomalie (station_id);
CREATE INDEX ix_anomalie_code         ON anomalie (code_anomalie);

-- ---------------------------------------------------------------------
-- 5. Données de référence fixes
-- ---------------------------------------------------------------------
INSERT INTO jour (no_jour, nom_jour) VALUES
    (1,'Lundi'),(2,'Mardi'),(3,'Mercredi'),(4,'Jeudi'),(5,'Vendredi'),(6,'Samedi'),(7,'Dimanche');

-- ---------------------------------------------------------------------
-- 6. Fonction utilitaire et vues
-- ---------------------------------------------------------------------
-- Compare des noms de communes : minuscules, sans accents (quelle que soit la locale) ni ponctuation,
-- « st » -> « saint », sans mention « cedex » ni numéro d'arrondissement final
CREATE FUNCTION f_norm(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT regexp_replace(
             regexp_replace(
               regexp_replace(
                 regexp_replace(
                   regexp_replace(
                     lower(translate(coalesce(t, ''), 'àâäáãåéèêëîïíìôöóòõùûüúçñÿœæÀÂÄÁÃÅÉÈÊËÎÏÍÌÔÖÓÒÕÙÛÜÚÇÑŸŒÆ', 'aaaaaaeeeeiiiiooooouuuucnyoaaaaaaaeeeeiiiiooooouuuucnyoa')),
                     '\s+[0-9]+\s*(e|eme|er)?\s*$', ''),
                   '\mst\M', 'saint', 'g'),
                 '\mste\M', 'sainte', 'g'),
               'cedex.*$', ''),
             '[^a-z0-9]', '', 'g')
$$;


-- ---------------------------------------------------------------------
-- Prix valides uniquement : base de toutes les analyses (prix <= 0 ou > 5 EUR/L exclus)
CREATE VIEW v_prix_valide AS
SELECT r.station_id, r.carburant_id, c.libelle AS carburant, r.date_publication, r.prix_euro_litre
FROM releve_prix r JOIN carburant c USING (carburant_id)
WHERE NOT r.est_anomalie;

-- Dernier prix connu, calculé et non stocké (évite une redondance à tenir à jour)
CREATE VIEW v_dernier_prix AS
SELECT DISTINCT ON (station_id, carburant_id)
       station_id, carburant_id, date_publication, prix_euro_litre
FROM releve_prix
WHERE NOT est_anomalie
ORDER BY station_id, carburant_id, date_publication DESC;

-- Rattache chaque station à sa commune (COM) : un arrondissement municipal remonte à sa commune
CREATE VIEW v_station_commune AS
SELECT s.station_id, s.type_implantation, s.automate_24_24,
       COALESCE(c.code_insee_parent, c.code_insee) AS code_insee_commune,
       c.code_departement
FROM station s JOIN commune c USING (code_insee);

-- Population par commune (COM) : Paris, Lyon et Marseille sont recensées par arrondissement (ARM)
CREATE VIEW v_commune_population AS
SELECT COALESCE(c.code_insee_parent, c.code_insee) AS code_insee,
       SUM(c.population_municipale)                AS population_municipale
FROM commune c
WHERE c.population_municipale IS NOT NULL
GROUP BY 1;
