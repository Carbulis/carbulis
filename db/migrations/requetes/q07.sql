-- Q7. Proportion de stations proposant de l'E85, par région
--     (parmi les stations actives de la région)
WITH stations_actives AS (
    SELECT DISTINCT p.station_id FROM v_prix_valide p
), stations_e85 AS (
    SELECT DISTINCT p.station_id FROM v_prix_valide p WHERE p.carburant = 'E85'
)
SELECT r.libelle                                         AS region,
       COUNT(*)                                          AS nb_stations,
       COUNT(e.station_id)                               AS nb_stations_e85,
       ROUND(100.0 * COUNT(e.station_id) / COUNT(*), 1)  AS part_e85_pct
FROM stations_actives a
JOIN station s           ON s.station_id = a.station_id
JOIN commune c           ON c.code_insee = s.code_insee
JOIN departement d       ON d.code_departement = c.code_departement
JOIN region r            ON r.code_region = d.code_region
LEFT JOIN stations_e85 e ON e.station_id = a.station_id
GROUP BY r.libelle
ORDER BY part_e85_pct DESC;
