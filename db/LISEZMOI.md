# DATACarbu – Étape 1 : base PostgreSQL (POC 1er semestre 2026)

Tout est rejouable : aucun clic, aucune saisie à la main. Le schéma traduit le MCD et le
dictionnaire de données du groupe (17 tables).

## Contenu
| Fichier | Rôle |
|---|---|
| `migrations/00_creer_base.sql` | Crée la base `datacarbu` si elle n'existe pas |
| `migrations/01_creation_tables.sql` | Crée le schéma `datacarbu` : 17 tables, clés primaires et étrangères, NOT NULL / UNIQUE / CHECK, index, vues |
| `migrations/02_chargement.sql` | Lit les CSV de `donnees/` (`\copy`), nettoie, charge. Vide les tables avant de les remplir |
| `migrations/03_comptes.sql` | Crée `datacarbu_admin` (tous droits) et `datacarbu_lecture` (lecture seule). Aucun mot de passe dans les fichiers |
| `migrations/05_verifications.sql` | Lignes par table, doublons, clés étrangères orphelines, points de qualité |
| `migrations/requetes/q01…q15.sql` | Les 15 questions du compte-rendu, une par fichier |
| `migrations/04_requetes_compte_rendu.sql` | Lance les 15 requêtes et écrit leurs résultats dans `resultats/` |
| `migrations/run_all.sql` / `run.sh` | Enchaînent tout |
| `services/collector/charger_donnees.py` | Chargeur Python d'un autre schéma (14 tables, lit le XML). **Non utilisé ici** : à reprendre à l'étape 2 |

## Lancer (Mac)
Dans le Terminal, depuis le dossier du projet :
```bash
./run.sh
```
ou, dans `psql` (par exemple l'outil PSQL de pgAdmin) :
```
\cd '/Users/<toi>/Documents/DATACarbu'
\i migrations/run_all.sql
```
Puis, dans psql, choisir les mots de passe (saisie masquée) :
```
\password datacarbu_admin
\password datacarbu_lecture
```

## Choix à connaître
- **Périmètre** : 1er semestre 2026 seulement (compte-rendu, point 4). `releves_prix_juillet_decembre_2026.csv` n'est pas chargé.
- **Clé de `releve_prix`** : `(station_id, carburant_id, date_publication)`. Insertions seulement, jamais de mise à jour.
- **Collecte** : chaque fichier de prix lu crée une ligne dans `collecte_api` (source `historique_xml`) avec ses compteurs.
- **Prix aberrants** (≤ 0 ou > 5 €/L) : gardés, `est_anomalie = TRUE`, exclus par la vue `v_prix_valide` (aucun dans le jeu fourni).
- **Nettoyage tracé dans `anomalie`** : coordonnées, textes corrigés, doublons de clé (prix, ruptures, fermetures), dates de rupture invalides, créneaux sur jour fermé, communes introuvables.
- **Station 13500010** : type « N » ramené à « R » (hypothèse, tracée dans `anomalie`).
- **Population** : portée par `commune` (une année de référence, supposée 2023, car les CSV ne l'indiquent pas). Paris, Lyon et Marseille sont recensées par arrondissement : la vue `v_commune_population` les regroupe.
- **Stations sans commune** : celles qui restent après les trois méthodes de rattachement restent à `code_insee` vide et sont tracées.
- `01_creation_tables.sql` efface le schéma `datacarbu` (données comprises) ; rejouer ensuite 02 et 03.

## Dans le dépôt Carbulis
- Les scripts SQL sont dans `db/migrations/` ; on lance tout depuis le dossier `db/` (`./run.sh`).
- Les CSV nettoyés vont dans `db/donnees/` : ils ne sont **jamais** envoyés sur GitHub (voir `.gitignore`). Ils sont dans le Drive du groupe, dossier « csv propre ».
- Les résultats des requêtes sont écrits dans `db/resultats/`, lui aussi ignoré par Git.
- En production, la base est la ressource PostgreSQL 16 « carbulis-db » du projet Coolify, en accès privé (aucun port ouvert vers Internet). Les mots de passe sont dans Coolify, jamais dans le dépôt.
