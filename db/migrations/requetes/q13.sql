-- Q13. Les 5 services les plus fréquents parmi les 10 % de stations les moins chères
--      en gazole, comparés à l'ensemble des stations
WITH prix_station AS (
    SELECT p.station_id, AVG(p.prix_euro_litre) AS prix_moyen
    FROM v_prix_valide p WHERE p.carburant = 'Gazole'
    GROUP BY p.station_id
), deciles AS (
    SELECT station_id, NTILE(10) OVER (ORDER BY prix_moyen) AS decile FROM prix_station
), freq AS (
    SELECT sv.libelle,
           100.0 * COUNT(*) FILTER (WHERE d.decile = 1) / (SELECT COUNT(*) FROM deciles WHERE decile = 1) AS pct_moins_cheres,
           100.0 * COUNT(*) / (SELECT COUNT(*) FROM deciles)                                             AS pct_toutes
    FROM deciles d
    JOIN station_service ss ON ss.station_id = d.station_id
    JOIN service sv         ON sv.id_service = ss.id_service
    GROUP BY sv.libelle
)
SELECT libelle                                  AS service,
       ROUND(pct_moins_cheres, 1)               AS pct_stations_10pct_moins_cheres,
       ROUND(pct_toutes, 1)                     AS pct_toutes_stations,
       ROUND(pct_moins_cheres - pct_toutes, 1)  AS ecart_points
FROM freq
ORDER BY pct_moins_cheres DESC
LIMIT 5;
