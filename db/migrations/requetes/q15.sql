-- Q15. Flotte de 50 véhicules x 150 L de gazole par mois = 7 500 L/mois.
--      Économie mensuelle théorique si tous les pleins se font dans la station la moins chère
--      de la commune plutôt qu'au prix moyen communal (communes avec au moins 2 stations).
WITH prix_station AS (
    SELECT sc.code_insee_commune AS code_insee, p.station_id, AVG(p.prix_euro_litre) AS prix_moyen
    FROM v_prix_valide p
    JOIN v_station_commune sc ON sc.station_id = p.station_id
    WHERE p.carburant = 'Gazole'
    GROUP BY sc.code_insee_commune, p.station_id
), par_commune AS (
    SELECT code_insee,
           COUNT(*)        AS nb_stations,
           AVG(prix_moyen) AS prix_moyen_communal,
           MIN(prix_moyen) AS prix_min_communal
    FROM prix_station
    GROUP BY code_insee
    HAVING COUNT(*) >= 2
)
SELECT COUNT(*)                                                          AS nb_communes_comparees,
       50 * 150                                                          AS litres_par_mois,
       ROUND(AVG(prix_moyen_communal - prix_min_communal), 4)            AS gain_moyen_eur_par_litre,
       ROUND(50 * 150 * AVG(prix_moyen_communal - prix_min_communal), 2) AS economie_mensuelle_moyenne_eur,
       ROUND(50 * 150 * MAX(prix_moyen_communal - prix_min_communal), 2) AS economie_mensuelle_max_eur
FROM par_commune;
