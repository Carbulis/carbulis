# apps/mastra : outils, agents et workflows IA

Partie IA de Carbulis, avec Mastra (TypeScript). Cette première étape contient les **outils** ; les agents et workflows suivront.

## Commandes

```
pnpm install      # installer les dépendances
pnpm test         # lancer les tests (aucune base ni réseau nécessaire)
pnpm typecheck    # vérifier les types
```

## Les 6 outils (`src/tools`)

| Identifiant | Rôle | Source |
|---|---|---|
| `run-read-only-sql` | Requête SQL libre, une seule instruction SELECT, 200 lignes et 5 s au maximum | Base, compte `datacarbu_lecture` |
| `get-live-prices` | Prix actuels d'une station, date de mise à jour, prix périmé, ruptures | Flux instantané v2 (data.economie.gouv.fr) |
| `geocode-address` | Adresse vers latitude et longitude, avec score de confiance | Géoplateforme (`data.geopf.fr/geocodage`) |
| `find-nearby-stations` | Stations proches vendant un carburant, triées par prix ou distance | Base (`station`, `v_dernier_prix`, `fermeture`, `rupture`) |
| `read-forecasts` | Prévision du prix moyen à 7 jours par département, avec l'indication « bat la référence naïve » | Base (table `prevision`, à créer) |
| `draft-alert` | Brouillon d'alerte pour un client, jamais envoyé, en attente de validation humaine | Aucune (ne fait qu'un objet) |

Chaque outil a un schéma d'entrée et de sortie typé (zod) et une description qui dit à l'agent quand l'utiliser.

## Garde-fous déjà en place

- **INV-3, lecture seule** : connexion avec le compte `datacarbu_lecture`, chaque requête dans une transaction `READ ONLY` avec `statement_timeout` de 5 s ; en plus, `sql-guard.ts` refuse tout ce qui n'est pas un SELECT unique et limite le nombre de lignes.
- **INV-4, validation humaine** : `draft-alert` n'envoie ni n'écrit rien ; le brouillon porte le statut `en_attente_validation`.
- **INV-5, prévision honnête** : `read-forecasts` renvoie `utilisableEnAlerte: false` si le modèle ne bat pas la référence naïve.
- **INV-2, données à jour** : un prix de plus de 48 h est marqué `perime` ; une station fermée ou en rupture est signalée et placée en fin de liste, jamais masquée.

## Configuration

Une seule variable d'environnement, à définir dans Coolify (jamais dans le dépôt) :

- `MASTRA_DATABASE_URL_LECTURE` : chaîne de connexion du compte `datacarbu_lecture`.

## Points à valider avec Manelle

- **Table `prevision`** : l'outil suppose les colonnes `code_departement, carburant_id, date_cible, prix_prevu, date_calcul, mae_modele, mae_reference`. Tant que la table n'existe pas, l'outil répond « prévisions pas encore calculées ».
- **Limite de lignes du compte en lecture seule** : déjà appliquée côté outil (200 lignes) ; à doubler côté base si souhaité.
- **Heure des prix du flux** : les dates de mise à jour arrivent avec `+00:00` alors qu'elles semblent être en heure de Paris ; l'âge d'un prix peut être décalé d'une heure. Sans effet sur le seuil de 48 h.
