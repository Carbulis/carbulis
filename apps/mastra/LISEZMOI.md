# apps/mastra : outils, agents et workflows IA

Partie IA de Carbulis, avec Mastra (TypeScript) : 6 **outils** et 3 **agents**. Les workflows suivront.

## Commandes

```
pnpm install      # installer les dépendances
pnpm test         # lancer les tests (aucune base ni réseau nécessaire)
pnpm typecheck    # vérifier les types
pnpm ask "Quel est le prix du gazole à la station 83000011 ?"   # poser une question au superviseur
```

Pour `pnpm ask`, crée d'abord `apps/mastra/.env` avec la ligne `LLM_API_KEY=ta_clé` (fichier ignoré par Git, jamais commité).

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

## Les 3 agents (`src/agents`)

| Agent | Rôle | Outils |
|---|---|---|
| `supervisor` | Point d'entrée de l'espace de discussion. Ne calcule rien : confie la demande au bon agent, puis rédige la réponse finale | Aucun outil de données ; délègue à `price-analyst` et `alert-writer` |
| `price-analyst` | Prix, stations les moins chères, médiane locale, prévision | `geocode-address`, `find-nearby-stations`, `get-live-prices`, `read-forecasts`, `run-read-only-sql` |
| `alert-writer` | Analyse un client et prépare un brouillon d'alerte | `run-read-only-sql`, `read-forecasts`, `draft-alert` |

Appel depuis la plateforme : `askAgent(createSupervisorAgent(), question)` renvoie la réponse, la liste des appels d'outils (outil, entrée, durée, statut, aperçu du résultat), les jetons utilisés et le coût en euros.

Les tests jouent la vraie boucle Mastra avec un modèle simulé (`test/scripted-model.ts`) : aucun appel à Mistral, aucune clé nécessaire.

## Garde-fous déjà en place

- **INV-3, lecture seule** : connexion avec le compte `datacarbu_lecture`, chaque requête dans une transaction `READ ONLY` avec `statement_timeout` de 5 s ; en plus, `sql-guard.ts` refuse tout ce qui n'est pas un SELECT unique et limite le nombre de lignes.
- **INV-4, validation humaine** : `draft-alert` n'envoie ni n'écrit rien ; le brouillon porte le statut `en_attente_validation`.
- **INV-5, prévision honnête** : `read-forecasts` renvoie `utilisableEnAlerte: false` si le modèle ne bat pas la référence naïve.
- **INV-2, données à jour** : un prix de plus de 48 h est marqué `perime` ; une station fermée ou en rupture est signalée et placée en fin de liste, jamais masquée.

- **Nombre d'étapes** : 6 pour le superviseur, 8 pour chaque agent spécialisé (`maxSteps`).
- **Budget d'outils** : 15 appels au maximum par question, tous agents confondus ; au-delà, l'appel est bloqué et l'agent doit répondre avec ce qu'il a.
- **Pas de relance inutile** : un outil en erreur de configuration (base non configurée, accès refusé) est bloqué dès le 1er échec ; une autre erreur, après 2 échecs. L'agent doit alors dire que la donnée manque.
- **Traçabilité** : chaque appel d'outil, y compris ceux des sous-agents, est enregistré pour la question en cours.
- **Coût** : jetons d'entrée et de sortie, convertis en euros avec un tarif configurable.

## Configuration

Variables d'environnement, à définir dans Coolify (jamais dans le dépôt) :

- `MASTRA_DATABASE_URL_LECTURE` : chaîne de connexion du compte `datacarbu_lecture`.
- `LLM_API_KEY` : clé de l'API Mistral (déjà listée dans `.env.example`).
- `MASTRA_MODEL_ID` (facultatif) : modèle utilisé, par défaut `mistral/mistral-small-latest`.
- `MASTRA_PRICE_INPUT_EUR_PER_MTOK`, `MASTRA_PRICE_OUTPUT_EUR_PER_MTOK` (facultatif) : tarif par million de jetons. Les valeurs par défaut (0,10 € et 0,30 €) sont **à confirmer** sur la page de tarifs de Mistral.

## Points à valider avec Manelle

- **Table `prevision`** : l'outil suppose les colonnes `code_departement, carburant_id, date_cible, prix_prevu, date_calcul, mae_modele, mae_reference`. Tant que la table n'existe pas, l'outil répond « prévisions pas encore calculées ».
- **Limite de lignes du compte en lecture seule** : déjà appliquée côté outil (200 lignes) ; à doubler côté base si souhaité.
- **Heure des prix du flux** : les dates de mise à jour arrivent avec `+00:00` alors qu'elles semblent être en heure de Paris ; l'âge d'un prix peut être décalé d'une heure. Sans effet sur le seuil de 48 h.
- **Mémoire des agents** : pas encore ajoutée. Elle demande une base où écrire, alors que les agents n'ont qu'un compte en lecture seule, et la durée de conservation est une question ouverte du PRD (OQ-10, Karim). À trancher avant de l'activer.
