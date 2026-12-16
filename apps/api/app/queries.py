"""Requêtes SQL de l'API. Toutes en lecture seule, toutes paramétrées (jamais de texte collé dans le SQL)."""

FUEL_BY_NAME = "SELECT carburant_id, libelle FROM carburant WHERE lower(libelle) = lower(%(name)s)"
FUELS = "SELECT carburant_id, libelle FROM carburant ORDER BY carburant_id"

# Distance de grand cercle (formule de haversine), calculée en SQL après un filtre rectangulaire.
NEARBY = """
SELECT * FROM (
  SELECT s.station_id, s.adresse, s.code_postal, c.libelle AS commune, s.automate_24_24,
         s.latitude::float8 AS latitude, s.longitude::float8 AS longitude,
         p.prix_euro_litre::float8 AS prix, p.date_publication,
         (r.station_id IS NOT NULL) AS en_rupture,
         6371 * 2 * asin(sqrt(
             power(sin(radians(s.latitude::float8 - %(lat)s) / 2), 2)
           + cos(radians(%(lat)s)) * cos(radians(s.latitude::float8))
             * power(sin(radians(s.longitude::float8 - %(lon)s) / 2), 2))) AS distance_km
  FROM station s
  LEFT JOIN commune c ON c.code_insee = s.code_insee
  LEFT JOIN LATERAL (
      SELECT prix_euro_litre, date_publication FROM releve_prix
      WHERE station_id = s.station_id AND carburant_id = %(fuel)s AND NOT est_anomalie
      ORDER BY date_publication DESC LIMIT 1) p ON TRUE
  LEFT JOIN LATERAL (
      SELECT station_id FROM rupture
      WHERE station_id = s.station_id AND carburant_id = %(fuel)s AND rupture_fin IS NULL LIMIT 1) r ON TRUE
  WHERE s.statut_coordonnees = 'standard'
    AND s.latitude  BETWEEN %(lat_min)s AND %(lat_max)s
    AND s.longitude BETWEEN %(lon_min)s AND %(lon_max)s
) t
WHERE distance_km <= %(radius)s
ORDER BY distance_km
LIMIT 2000
"""

STATION = """
SELECT s.station_id, s.adresse, s.code_postal, c.libelle AS commune, s.automate_24_24,
       s.latitude::float8 AS latitude, s.longitude::float8 AS longitude
FROM station s LEFT JOIN commune c ON c.code_insee = s.code_insee
WHERE s.station_id = %(id)s
"""

STATION_PRICES = """
SELECT k.libelle AS carburant, p.prix_euro_litre::float8 AS prix, p.date_publication,
       EXISTS (SELECT 1 FROM rupture r WHERE r.station_id = %(id)s AND r.carburant_id = k.carburant_id
               AND r.rupture_fin IS NULL) AS en_rupture
FROM carburant k
JOIN LATERAL (SELECT prix_euro_litre, date_publication FROM releve_prix
              WHERE station_id = %(id)s AND carburant_id = k.carburant_id AND NOT est_anomalie
              ORDER BY date_publication DESC LIMIT 1) p ON TRUE
ORDER BY k.carburant_id
"""

STATION_HOURS = """
SELECT j.no_jour, j.nom_jour, h.ferme, cr.num_creneau, cr.heure_ouverture, cr.heure_fermeture
FROM horaire_jour h
JOIN jour j ON j.no_jour = h.no_jour
LEFT JOIN creneau cr ON cr.station_id = h.station_id AND cr.no_jour = h.no_jour
WHERE h.station_id = %(id)s
ORDER BY j.no_jour, cr.num_creneau
"""

# Même série que le calcul des prévisions : prix moyen des stations, chacune avec son dernier prix connu ce jour-là.
HISTORY = """
SELECT d.jour::date AS jour, round(avg(p.prix_euro_litre), 3)::float8 AS prix_moyen, count(*) AS nb_stations
FROM generate_series(current_date - %(days)s, current_date, interval '1 day') AS d(jour)
CROSS JOIN LATERAL (
    SELECT DISTINCT ON (r.station_id) r.prix_euro_litre
    FROM releve_prix r
    WHERE r.carburant_id = %(fuel)s AND NOT r.est_anomalie
      AND r.date_publication <  d.jour + interval '1 day'
      AND r.date_publication >= d.jour - interval '14 days'
    ORDER BY r.station_id, r.date_publication DESC
) p
GROUP BY d.jour ORDER BY d.jour
"""

FORECAST = """
SELECT date_calcul, date_cible, prix_prevu::float8 AS prix_prevu, prix_bas::float8 AS prix_bas,
       prix_haut::float8 AS prix_haut, tendance, confiance, nb_jours_utilises
FROM prevision
WHERE carburant_id = %(fuel)s
  AND date_calcul = (SELECT max(date_calcul) FROM prevision WHERE carburant_id = %(fuel)s)
ORDER BY date_cible
"""

LAST_COLLECTION = """
SELECT statut, date_fin, nb_lignes_recues, nb_lignes_inserees,
       extract(epoch FROM (now() - date_debut))::int / 60 AS age_minutes
FROM collecte_api WHERE source = 'MINEFI_INSTANT' ORDER BY id_collecte DESC LIMIT 1
"""
