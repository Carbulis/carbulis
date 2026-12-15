-- Q3. Les 10 départements où le gazole est le plus cher en moyenne
SELECT d.code_departement                  AS code_dep,
       d.libelle                           AS departement,
       ROUND(AVG(p.prix_euro_litre), 3)    AS prix_moyen_gazole
FROM v_prix_valide p
JOIN station s      ON s.station_id = p.station_id
JOIN commune c      ON c.code_insee = s.code_insee
JOIN departement d  ON d.code_departement = c.code_departement
WHERE p.carburant = 'Gazole'
GROUP BY d.code_departement, d.libelle
ORDER BY prix_moyen_gazole DESC
LIMIT 10;
