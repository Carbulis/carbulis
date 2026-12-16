-- =====================================================================
-- DATACarbu - Script 00 : création de la base (rejouable)
-- À lancer connecté à la base "postgres" :  \i migrations/00_creer_base.sql
-- Ne fait rien si la base existe déjà.
-- =====================================================================
SELECT 'CREATE DATABASE datacarbu ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT 1 FROM pg_database WHERE datname = 'datacarbu')
\gexec
