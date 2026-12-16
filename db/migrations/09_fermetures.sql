-- =====================================================================
-- DATACarbu - Script 09 : alimenter les fermetures de stations (définitives ou temporaires)
-- La table `fermeture` existe depuis le script 01 mais n'était alimentée par rien : le flux
-- instantané ne contient AUCUN champ de fermeture. Elles viennent du fichier quotidien du
-- ministère (balise <fermeture> de chaque <pdv>), lu par le collecteur
-- (commande : python -m datacarbu_collector closures). Exigence INV-2.
-- Ajoute seulement 2 colonnes et une vue, SANS toucher aux lignes existantes. Rejouable.
-- À lancer connecté à la base datacarbu, après 01 à 03, 07 et 08 :
--     \i migrations/09_fermetures.sql
-- =====================================================================
\set ON_ERROR_STOP on
SET search_path TO datacarbu;

-- derniere_vue : dernier fichier quotidien où la fermeture figurait. NULL pour les lignes
-- historiques déjà présentes : elles ne sont jamais présentées comme « en cours ».
ALTER TABLE fermeture ADD COLUMN IF NOT EXISTS derniere_vue TIMESTAMPTZ;
ALTER TABLE fermeture ADD COLUMN IF NOT EXISTS id_collecte BIGINT REFERENCES collecte_api (id_collecte);
CREATE INDEX IF NOT EXISTS ix_fermeture_vue ON fermeture (derniere_vue DESC);

-- Fermetures « en cours » : début passé, fin absente ou à venir, ET encore signalées par le
-- fichier des 3 derniers jours. Une fermeture qui disparaît du fichier n'est plus considérée en
-- cours ; si le collecteur s'arrête, la vue se vide : jamais de fermeture périmée présentée comme actuelle.
-- Types : 'T' = temporaire, 'D' = définitive (comme dans le script 01).
CREATE OR REPLACE VIEW v_fermeture_en_cours AS
SELECT station_id, fermeture_type, fermeture_debut, fermeture_fin, derniere_vue
FROM fermeture
WHERE fermeture_debut <= now()
  AND (fermeture_fin IS NULL OR fermeture_fin > now())
  AND derniere_vue >= now() - interval '3 days';

-- Le compte de lecture est normalement créé par le script 03 ; on le crée ici s'il manque
-- (base de test, ou ordre de scripts différent). Sans mot de passe : \password datacarbu_lecture.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'datacarbu_lecture') THEN
    CREATE ROLE datacarbu_lecture LOGIN;
  END IF;
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO datacarbu_lecture', current_database());
END $$;
GRANT USAGE ON SCHEMA datacarbu TO datacarbu_lecture;

-- Le collecteur écrit (jamais de DELETE : l'historique reste) ; l'API et les agents lisent.
GRANT SELECT, INSERT, UPDATE ON fermeture TO datacarbu_collecte;
GRANT SELECT ON fermeture, v_fermeture_en_cours TO datacarbu_lecture;
