-- Q11. Les 3 stations les moins chères en gazole dans les départements 13, 33, 59, 69 et 75
--      (prix moyen de la station sur la période)
WITH prix_station AS (
    SELECT c.code_departement, s.station_id, s.adresse, c.libelle,
           AVG(p.prix_euro_litre) AS prix_moyen
    FROM v_prix_valide p
    JOIN station s ON s.station_id = p.station_id
    JOIN commune c ON c.code_insee = s.code_insee
    WHERE p.carburant = 'Gazole'
      AND c.code_departement IN ('13','33','59','69','75')
    GROUP BY c.code_departement, s.station_id, s.adresse, c.libelle
), classement AS (
    SELECT ps.*, RANK() OVER (PARTITION BY code_departement ORDER BY prix_moyen) AS rang
    FROM prix_station ps
)
SELECT code_departement AS dep, rang, station_id AS station, adresse, libelle AS commune,
       ROUND(prix_moyen, 3) AS prix_moyen_gazole
FROM classement
WHERE rang <= 3
ORDER BY dep, rang, station;
