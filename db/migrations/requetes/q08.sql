-- Q8. Les 20 stations ayant connu le plus de ruptures, avec leur commune et la durée cumulée.
--     Seule la partie de chaque rupture comprise dans la période est comptée (certaines
--     ruptures définitives ont commencé en 2017). Une rupture sans date de fin court
--     jusqu'à la fin de la période.
WITH periode AS (SELECT MIN(date_publication) AS debut, MAX(date_publication) AS fin FROM releve_prix),
ruptures_periode AS (
    SELECT ru.station_id,
           GREATEST(ru.rupture_debut, pe.debut)                 AS debut_effectif,
           LEAST(COALESCE(ru.rupture_fin, pe.fin), pe.fin)      AS fin_effective
    FROM rupture ru CROSS JOIN periode pe
    WHERE ru.rupture_debut <= pe.fin
      AND COALESCE(ru.rupture_fin, pe.fin) >= pe.debut
)
SELECT s.station_id                                              AS station,
       s.adresse                                                 AS adresse,
       c.libelle                                                 AS commune,
       COUNT(*)                                                  AS nb_ruptures,
       JUSTIFY_HOURS(SUM(rp.fin_effective - rp.debut_effectif))  AS duree_cumulee
FROM ruptures_periode rp
JOIN station s       ON s.station_id = rp.station_id
LEFT JOIN commune c  ON c.code_insee = s.code_insee
GROUP BY s.station_id, s.adresse, c.libelle
ORDER BY nb_ruptures DESC, duree_cumulee DESC
LIMIT 20;
