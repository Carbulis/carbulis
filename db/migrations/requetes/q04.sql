-- Q4. Écart de prix moyen (en %) entre stations d'autoroute et de route, pour chaque carburant
SELECT p.carburant                                                                   AS carburant,
       ROUND(AVG(p.prix_euro_litre) FILTER (WHERE s.type_implantation = 'A'), 3)     AS prix_moyen_autoroute,
       ROUND(AVG(p.prix_euro_litre) FILTER (WHERE s.type_implantation = 'R'), 3)     AS prix_moyen_route,
       ROUND(100 * (AVG(p.prix_euro_litre) FILTER (WHERE s.type_implantation = 'A')
                  / AVG(p.prix_euro_litre) FILTER (WHERE s.type_implantation = 'R') - 1), 2) AS ecart_pct
FROM v_prix_valide p
JOIN station s ON s.station_id = p.station_id
GROUP BY p.carburant
ORDER BY ecart_pct DESC;
