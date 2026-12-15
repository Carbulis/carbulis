-- Q5. Évolution du prix moyen hebdomadaire du gazole sur la période
SELECT DATE_TRUNC('week', p.date_publication)::date AS semaine_du,
       ROUND(AVG(p.prix_euro_litre), 3)             AS prix_moyen_gazole,
       COUNT(*)                                     AS nb_releves
FROM v_prix_valide p
WHERE p.carburant = 'Gazole'
GROUP BY semaine_du
ORDER BY semaine_du;
