-- Q2. Prix moyen de chaque carburant sur la période, pour la France entière
SELECT p.carburant                         AS carburant,
       ROUND(AVG(p.prix_euro_litre), 3)    AS prix_moyen_eur_l,
       COUNT(*)                            AS nb_releves
FROM v_prix_valide p
GROUP BY p.carburant
ORDER BY prix_moyen_eur_l DESC;
