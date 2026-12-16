-- =====================================================================
-- DATACarbu - Enchaîne tous les scripts (rejouable de bout en bout)
-- À lancer depuis la RACINE du projet, connecté à la base "postgres" :
--     \cd '/chemin/vers/DATACarbu'
--     \i migrations/run_all.sql
-- Durée : environ 2 à 5 minutes (surtout le chargement des prix).
-- =====================================================================
\set ON_ERROR_STOP on
\i migrations/00_creer_base.sql
\c datacarbu
\i migrations/01_creation_tables.sql
\i migrations/02_chargement.sql
\i migrations/03_comptes.sql
\i migrations/05_verifications.sql
\i migrations/04_requetes_compte_rendu.sql
\i migrations/06_apercu_tables.sql
\i migrations/07_collecte_automatisee.sql
\i migrations/08_previsions_api.sql
\i migrations/09_fermetures.sql
\echo '=== Terminé. Définir les mots de passe : \\password datacarbu_admin  puis  \\password datacarbu_lecture  puis  \password datacarbu_collecte'
