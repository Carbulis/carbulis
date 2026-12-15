-- Q14. Les 10 départements où l'écart entre la station la plus chère et la moins chère
--      en gazole est le plus important (prix moyen de chaque station sur la période)
WITH prix_station AS (
    SELECT c.code_departement, p.station_id, AVG(p.prix_euro_litre) AS prix_moyen
    FROM v_prix_valide p
    JOIN station s ON s.station_id = p.station_id
    JOIN commune c ON c.code_insee = s.code_insee
    WHERE p.carburant = 'Gazole'
    GROUP BY c.code_departement, p.station_id
)
SELECT d.code_departement                                AS code_dep,
       d.libelle                                         AS departement,
       ROUND(MIN(ps.prix_moyen), 3)                      AS prix_min,
       ROUND(MAX(ps.prix_moyen), 3)                      AS prix_max,
       ROUND(MAX(ps.prix_moyen) - MIN(ps.prix_moyen), 3) AS ecart_eur_l
FROM prix_station ps
JOIN departement d ON d.code_departement = ps.code_departement
GROUP BY d.code_departement, d.libelle
ORDER BY ecart_eur_l DESC
LIMIT 10;
