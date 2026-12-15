-- Q12. Nombre moyen de changements de prix par station et par semaine, route vs autoroute
--      (chaque relevé de l'historique correspond à une mise à jour de prix)
WITH periode AS (
    SELECT GREATEST(EXTRACT(EPOCH FROM MAX(date_publication) - MIN(date_publication)) / 604800.0, 1) AS nb_semaines
    FROM releve_prix
), changements AS (
    SELECT s.station_id, s.type_implantation, COUNT(*) AS nb_changements
    FROM releve_prix r
    JOIN station s ON s.station_id = r.station_id
    WHERE NOT r.est_anomalie
    GROUP BY s.station_id, s.type_implantation
)
SELECT CASE ch.type_implantation WHEN 'A' THEN 'Autoroute' ELSE 'Route' END AS implantation,
       COUNT(*)                                                             AS nb_stations,
       ROUND(AVG(ch.nb_changements / pe.nb_semaines)::numeric, 2)           AS changements_par_semaine
FROM changements ch CROSS JOIN periode pe
GROUP BY ch.type_implantation
ORDER BY implantation;
