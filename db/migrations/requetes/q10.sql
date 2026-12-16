-- Q10. Communes de plus de 20 000 habitants sans aucune station ouverte 24h/24
--      (automate 24h/24). Outre-mer exclu : le flux du ministère n'y publie pas de station.
SELECT c.code_insee            AS code_insee,
       c.libelle               AS commune,
       d.libelle               AS departement,
       vp.population_municipale AS population
FROM commune c
JOIN departement d            ON d.code_departement = c.code_departement
JOIN v_commune_population vp  ON vp.code_insee = c.code_insee
WHERE c.type_commune = 'COM'
  AND vp.population_municipale > 20000
  AND c.code_departement NOT LIKE '97%'
  AND NOT EXISTS (SELECT 1 FROM v_station_commune sc
                  WHERE sc.code_insee_commune = c.code_insee AND sc.automate_24_24)
ORDER BY population DESC;
