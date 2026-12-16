-- Q1. Nombre de stations actives par région, classées par ordre décroissant
--     (station active = au moins un prix valide publié sur la période)
SELECT r.libelle                       AS region,
       COUNT(DISTINCT s.station_id)    AS nb_stations_actives
FROM station s
JOIN commune c      ON c.code_insee = s.code_insee
JOIN departement d  ON d.code_departement = c.code_departement
JOIN region r       ON r.code_region = d.code_region
WHERE EXISTS (SELECT 1 FROM v_prix_valide p WHERE p.station_id = s.station_id)
GROUP BY r.libelle
ORDER BY nb_stations_actives DESC;
