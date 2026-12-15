-- Q9. Régions classées par nombre de stations actives pour 10 000 habitants
WITH pop_region AS (
    SELECT d.code_region, SUM(vp.population_municipale) AS population
    FROM v_commune_population vp
    JOIN commune c     ON c.code_insee = vp.code_insee
    JOIN departement d ON d.code_departement = c.code_departement
    GROUP BY d.code_region
), stations_region AS (
    SELECT d.code_region, COUNT(*) AS nb_stations
    FROM station s
    JOIN commune c     ON c.code_insee = s.code_insee
    JOIN departement d ON d.code_departement = c.code_departement
    WHERE EXISTS (SELECT 1 FROM v_prix_valide p WHERE p.station_id = s.station_id)
    GROUP BY d.code_region
)
SELECT r.libelle                                          AS region,
       sr.nb_stations                                     AS nb_stations,
       pr.population                                      AS population,
       ROUND(10000.0 * sr.nb_stations / pr.population, 2) AS stations_pour_10000_hab
FROM region r
JOIN pop_region pr      ON pr.code_region = r.code_region
JOIN stations_region sr ON sr.code_region = r.code_region
ORDER BY stations_pour_10000_hab DESC;
