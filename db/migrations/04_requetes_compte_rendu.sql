-- =====================================================================
-- DATACarbu - Script 04 : les 15 requêtes du compte-rendu
-- Chaque requête est dans migrations/requetes/qNN.sql ; son résultat est écrit en CSV
-- dans resultats/qNN.csv (sert à produire le PDF). Prix aberrants exclus (vue v_prix_valide).
-- Usage (depuis la racine du projet) : psql -d datacarbu -f migrations/04_requetes_compte_rendu.sql
-- =====================================================================
\set ON_ERROR_STOP on
SET search_path TO datacarbu;
\pset format csv
\echo 'Q01'
\o resultats/q01.csv
\i migrations/requetes/q01.sql
\echo 'Q02'
\o resultats/q02.csv
\i migrations/requetes/q02.sql
\echo 'Q03'
\o resultats/q03.csv
\i migrations/requetes/q03.sql
\echo 'Q04'
\o resultats/q04.csv
\i migrations/requetes/q04.sql
\echo 'Q05'
\o resultats/q05.csv
\i migrations/requetes/q05.sql
\echo 'Q06'
\o resultats/q06.csv
\i migrations/requetes/q06.sql
\echo 'Q07'
\o resultats/q07.csv
\i migrations/requetes/q07.sql
\echo 'Q08'
\o resultats/q08.csv
\i migrations/requetes/q08.sql
\echo 'Q09'
\o resultats/q09.csv
\i migrations/requetes/q09.sql
\echo 'Q10'
\o resultats/q10.csv
\i migrations/requetes/q10.sql
\echo 'Q11'
\o resultats/q11.csv
\i migrations/requetes/q11.sql
\echo 'Q12'
\o resultats/q12.csv
\i migrations/requetes/q12.sql
\echo 'Q13'
\o resultats/q13.csv
\i migrations/requetes/q13.sql
\echo 'Q14'
\o resultats/q14.csv
\i migrations/requetes/q14.sql
\echo 'Q15'
\o resultats/q15.csv
\i migrations/requetes/q15.sql
\o
\pset format aligned
