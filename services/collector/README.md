# Collecteur de prix (DATACarbu)

Récupère les prix publics des carburants (flux data.gouv.fr, actualisé toutes les 10 minutes) et ajoute dans la base les **nouveaux** relevés. Une exécution = une commande :

```
python -m datacarbu_collector collect
```

Le code est dans `datacarbu_collector/`. L'ancien script `charger_donnees.py` est un chargement ponctuel de l'historique, écrit pour une version précédente du schéma : il n'est pas utilisé par le service et ne correspond plus à `db/migrations/01_creation_tables.sql`.

## Ce que fait chaque exécution

1. Écrit une ligne dans `collecte_api` (le journal) **avant** de télécharger : si le processus est tué, la trace reste, avec le statut `echec`.
2. Télécharge le flux (délai maximum 120 s, 4 essais avec attente 2 s, 4 s, 8 s ; nouvel essai sur erreur réseau, délai dépassé, réponse tronquée, HTTP 429 et 5xx ; refus d'une réponse de moins de 1000 stations).
3. Ajoute un relevé **seulement si sa date de publication est plus récente** que le dernier relevé connu de cette station pour ce carburant. Relancer deux fois la collecte n'ajoute donc rien la deuxième fois.
4. Met à jour la ligne du journal : durée, lignes reçues / insérées / ignorées, code HTTP, statut, message.

| Statut | Sens |
|---|---|
| `succes` | tout est lu, rien d'inutilisable |
| `partiel` | des relevés sont enregistrés, mais certaines valeurs sont inutilisables ou des stations sont absentes de la table `station` (le message les liste) |
| `echec` | rien enregistré ; le message dit pourquoi |

Une erreur ne bloque jamais les collectes suivantes. Deux exécutions ne se chevauchent pas (verrou en base) : la seconde s'arrête en `echec` avec un message clair.

Choix à connaître :
- Les stations inconnues sont **comptées et ignorées**, jamais créées (on n'invente pas de donnée).
- Les dates sont conservées à l'heure de Paris, comme l'historique déjà chargé.
- Les ruptures de stock ne sont pas encore enregistrées (le flux ne donne pas de date de début).
- Un prix hors de ]0 ; 5] €/L est enregistré avec `est_anomalie = TRUE`, comme dans l'historique.

## Mise en place (une seule fois)

1. **Base** : lancer `db/migrations/07_collecte_automatisee.sql` (déjà inclus dans `run_all.sql`), puis choisir le mot de passe du compte dédié, dans psql : `\password datacarbu_collecte`. Ce compte peut seulement lire `station` et `carburant`, ajouter des relevés et tenir le journal.
2. **Coolify** : nouvelle application depuis ce dépôt, *Base Directory* `/services/collector`, type *Dockerfile*, aucun domaine. Variable d'environnement : `DATACARBU_DSN` = adresse de la base avec le compte `datacarbu_collecte` (la valeur reste dans Coolify, jamais dans Git).
3. **Tâche planifiée** (*Scheduled Tasks* de l'application) :
   - commande : `python -m datacarbu_collector collect`
   - fréquence : `*/30 * * * *` (toutes les 30 minutes)
4. Vérifier après la première exécution :
   `SELECT statut, nb_lignes_recues, nb_lignes_inserees, date_fin - date_debut AS duree FROM datacarbu.collecte_api ORDER BY id_collecte DESC LIMIT 5;`

Code de sortie : 0 = succès ou partiel, 1 = échec (voir le journal), 2 = configuration absente ou base injoignable.

## Tests

```
pip install -r requirements-dev.txt
python -m pytest                       # tests unitaires seulement
DATACARBU_TEST_DSN="dbname=datacarbu_test" python -m pytest   # + tests sur une vraie base PostgreSQL
```

La base de test doit avoir un nom finissant par `_test` : les tests en refusent toute autre. Ils recréent le schéma `datacarbu` et ne doivent jamais viser la base partagée. La CI les lance sur une base PostgreSQL jetable.

## Prévision quotidienne

```
python -m datacarbu_collector forecast
```

Recalcule, pour chaque carburant, la prévision à 7 jours du prix moyen et l'écrit dans la table `prevision` (script `db/migrations/08_previsions_api.sql`). Méthode : régression linéaire pondérée sur les 14 derniers jours fiables, tendance amortie, intervalle à 80 % (voir `datacarbu_collector/forecast.py`). Un jour n'est fiable que s'il repose sur au moins 100 stations ; en dessous de 8 jours fiables, **aucune prévision n'est écrite** pour ce carburant.

- Chaque exécution laisse une ligne dans le journal `collecte_api` avec `source = 'PREVISION_QUOTIDIENNE'` (même statuts : `succes`, `partiel` si un carburant n'a pas assez de données, `echec`).
- Relancer le même jour remplace la prévision du jour, sans doublon.
- **Coolify** : dans l'application du collecteur, ajouter une seconde tâche planifiée : commande `python -m datacarbu_collector forecast`, fréquence `15 4 * * *` (chaque nuit). Le compte `datacarbu_collecte` reçoit les droits nécessaires par le script 08.
- Vérification : `SELECT carburant_id, date_calcul, count(*) FROM datacarbu.prevision GROUP BY 1, 2 ORDER BY 2 DESC LIMIT 6;`

## Fermetures de stations (INV-2)

```
python -m datacarbu_collector closures
```

Le flux instantané ne contient **aucun** champ de fermeture. Cette commande lit le fichier quotidien du ministère (XML zippé : un `<pdv>` par station avec ses balises `<fermeture type debut fin>`) et alimente la table `fermeture` du script 01 (types `T` = temporaire, `D` = définitive, comme dans le fichier réel du ministère vérifié le 16 décembre 2026). Elle ajoute les colonnes et la vue du script `db/migrations/09_fermetures.sql`, à lancer avant.

- Une fermeture n'est jamais supprimée. Chaque exécution met à jour `derniere_vue` pour celles qui figurent encore dans le fichier ; une date de fin qui apparaît plus tard est mise à jour.
- **Pour savoir si une station est fermée, lire la vue `v_fermeture_en_cours`** : début passé, fin absente ou à venir, et vue dans les 3 derniers jours. Si le collecteur s'arrête, la vue se vide au lieu de montrer des fermetures périmées. Les lignes historiques (sans `derniere_vue`) n'y apparaissent jamais.
- Une ligne du journal `collecte_api` par exécution, avec la source `MINEFI_FERMETURES`. Un fichier de moins de 1000 stations est refusé (tronqué ou mauvais fichier) et rien n'est enregistré. Stations inconnues : comptées, jamais créées.
- Adresse du fichier : par défaut celle du ministère ; modifiable avec la variable `DATACARBU_FERMETURES_URL` (https obligatoire, pas un secret).
- **Coolify** : une troisième tâche planifiée dans l'application du collecteur : commande `python -m datacarbu_collector closures`, fréquence `30 5 * * *` (chaque matin).

Limite à connaître : le format (balise `<fermeture>`, attributs `type`, `debut`, `fin`) vient de la description officielle sur data.gouv.fr ; il n'a pas pu être vérifié sur un vrai fichier au moment de l'écriture. Au premier lancement, lire le journal (`SELECT statut, nb_lignes_recues, message_erreur FROM datacarbu.collecte_api WHERE source = 'MINEFI_FERMETURES' ORDER BY id_collecte DESC LIMIT 3;`) : `nb_lignes_recues` à 0 alors que des stations sont fermées signalerait un format différent.

