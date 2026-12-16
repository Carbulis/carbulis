-- Q6. Taux d'évolution du prix moyen du SP95-E10 (E10) entre le premier et le dernier mois
WITH mensuel AS (
    SELECT DATE_TRUNC('month', p.date_publication)::date AS mois, AVG(p.prix_euro_litre) AS prix_moyen
    FROM v_prix_valide p
    WHERE p.carburant = 'E10'
    GROUP BY mois
)
SELECT premier.mois                                                   AS premier_mois,
       ROUND(premier.prix_moyen, 3)                                   AS prix_premier_mois,
       dernier.mois                                                   AS dernier_mois,
       ROUND(dernier.prix_moyen, 3)                                   AS prix_dernier_mois,
       ROUND(100 * (dernier.prix_moyen / premier.prix_moyen - 1), 2)  AS taux_evolution_pct
FROM (SELECT * FROM mensuel ORDER BY mois ASC  LIMIT 1) AS premier,
     (SELECT * FROM mensuel ORDER BY mois DESC LIMIT 1) AS dernier;
