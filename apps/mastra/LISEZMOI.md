# apps/mastra : outils, agents et workflows IA

Partie IA de Carbulis, avec Mastra (TypeScript) : 6 **outils**, 3 **agents**, 2 **workflows** et un **serveur HTTP interne**.

## Commandes

```
pnpm install      # installer les dépendances
pnpm test         # lancer les tests (aucune base ni réseau nécessaire)
pnpm typecheck    # vérifier les types
pnpm ask "Quel est le prix du gazole à la station 83000011 ?"   # poser une question au superviseur
pnpm evaluate --sans-base   # lancer les questions d'évaluation (voir plus bas)
pnpm dev          # lancer le serveur en local (port 4111)
pnpm build        # compiler dans dist/
```

Pour `pnpm ask`, crée d'abord `apps/mastra/.env` avec la ligne `LLM_API_KEY=ta_clé` (fichier ignoré par Git, jamais commité).

## Les 6 outils (`src/tools`)

| Identifiant | Rôle | Source |
|---|---|---|
| `run-read-only-sql` | Requête SQL libre, une seule instruction SELECT, 200 lignes et 5 s au maximum | Base, compte `datacarbu_lecture` |
| `get-live-prices` | Prix actuels d'une station, date de mise à jour, prix périmé, ruptures, horaires du jour, fermeture en cours si connue | Flux instantané v2 (data.economie.gouv.fr) |
| `geocode-address` | Adresse vers latitude et longitude, avec score de confiance | Géoplateforme (`data.geopf.fr/geocodage`) |
| `find-nearby-stations` | Stations proches vendant un carburant, triées par prix ou distance, avec fermeture en cours si connue | Base (`station`, `v_dernier_prix`, `fermeture`, `rupture`) |
| `read-forecasts` | Prévision nationale du prix moyen à 7 jours, avec intervalle à 80 %, tendance et confiance | Base (table `prevision`, migration 08, calculée par le collecteur) |
| `draft-alert` | Brouillon d'alerte pour un client, jamais envoyé, en attente de validation humaine | Aucune (ne fait qu'un objet) |

Chaque outil a un schéma d'entrée et de sortie typé (zod) et une description qui dit à l'agent quand l'utiliser.

## Les 3 agents (`src/agents`)

| Agent | Rôle | Outils |
|---|---|---|
| `supervisor` | Point d'entrée de l'espace de discussion. Ne calcule rien : confie la demande au bon agent, puis rédige la réponse finale | Aucun outil de données ; délègue à `price-analyst` et `alert-writer` |
| `price-analyst` | Prix, stations les moins chères, médiane locale, prévision | `geocode-address`, `find-nearby-stations`, `get-live-prices`, `read-forecasts`, `run-read-only-sql` |
| `alert-writer` | Analyse un client et prépare un brouillon d'alerte | `get-live-prices`, `run-read-only-sql`, `read-forecasts`, `draft-alert` |

Appel depuis la plateforme : `askAgent(createSupervisorAgent(), question)` renvoie la réponse, la liste des appels d'outils (outil, entrée, durée, statut, aperçu du résultat), les jetons utilisés et le coût en euros.

Les requêtes SQL ont été vérifiées sur une base PostgreSQL 16 créée avec les migrations 01, 03, 07, 08 et 09, avec le compte `datacarbu_lecture`, en heure de Paris et en UTC.

Les tests jouent la vraie boucle Mastra avec un modèle simulé (`test/scripted-model.ts`) : aucun appel à Mistral, aucune clé nécessaire.

## Les 2 workflows (`src/workflows`)

| Workflow | Étapes | Résultat |
|---|---|---|
| `weekly-client-report` | 1. lit les prix médians de la semaine et de la semaine précédente dans le département, et la prévision ; 2. rédige le rapport avec ces seuls chiffres ; 3. **se met en pause** jusqu'à la décision d'un humain (valider, modifier ou refuser) | Rapport validé, modifié ou refusé, avec le nom du relecteur. **Jamais envoyé** par le workflow |
| `collection-monitoring` | 1. lit le journal `collecte_api` des dernières 24 h et la date du prix le plus récent ; 2. classe la situation | Niveau `ok`, `attention` ou `critique`, avec les constats en français |

Seuils de la surveillance (pour une collecte prévue toutes les 30 min) : **critique** si aucune collecte réussie depuis 3 intervalles ; **attention** si plus de 20 % d'échecs, moins de la moitié des collectes attendues, aucun prix inséré en 24 h, ou aucun prix publié depuis 6 h.

Le rapport hebdomadaire ne contient que des chiffres du marché : les transactions des clients ne sont pas encore disponibles (OQ-1). La prévision (nationale) n'y figure que si sa confiance est élevée (INV-5, règle provisoire).

## Le serveur (`src/server`)

Service **interne** : seule l'API Carbulis l'appelle, jamais le navigateur ni Internet. Toutes les routes sauf `/health` exigent l'en-tête `Authorization: Bearer <MASTRA_INTERNAL_TOKEN>`. Mastra Studio n'est pas inclus.

| Route | Rôle | Pour quel écran |
|---|---|---|
| `GET /health` | Vérifier que le serveur tourne | Coolify |
| `POST /agent/ask` `{ question }` | Réponse du superviseur, avec appels d'outils, jetons et coût | Espace de discussion |
| `POST /workflows/weekly-client-report` `{ clientId, codeDepartement, carburant, semaineDu }` | Lance le rapport ; renvoie le brouillon `en_attente_validation` et son `runId` | Écran de validation |
| `POST /workflows/weekly-client-report/:runId/review` `{ decision, relecteur, texteModifie?, note? }` | Applique la décision : `valider`, `modifier` ou `refuser` | Écran de validation |
| `POST /workflows/collection-monitoring` | Surveillance de la collecte | Tâche planifiée quotidienne |

Déploiement : `apps/mastra/Dockerfile`, application Coolify **sans domaine public**, port 4111.

## Évaluation (livrable 20)

Les 20 questions de la grille Excel sont dans `src/evaluation/questions.ts`. `pnpm evaluate` les pose aux deux systèmes : le système à plusieurs agents (superviseur) et un **agent unique** doté des 6 outils (`src/agents/single-agent.ts`, utilisé seulement pour cette comparaison).

```
pnpm evaluate --sans-base --station-fermee=ID   # les 12 questions sans base, deux systèmes
pnpm evaluate --only=1,4,13 --systeme=multi  # quelques questions, un seul système
pnpm evaluate --station-fermee=ID --station-perimee=ID   # active les questions 10 et 11 (10 : station dont les horaires publiés indiquent « fermé » aujourd'hui)
pnpm evaluate --pause=5                      # pause entre deux appels (offre gratuite Mistral limitée)
```

Résultat : `evaluation/resultats-<date>.csv` (séparateur « ; », virgule décimale, colonnes dans l'ordre de la feuille Résultats) et un `.json` complet. Le dossier `evaluation/` n'est pas versionné. La colonne « Bons outils » est un **contrôle automatique** (outils attendus présents, aucun outil interdit) ; la colonne « Réponse juste » reste à juger par un humain, avec la réponse de référence.

## Garde-fous déjà en place

- **INV-3, lecture seule** : connexion avec le compte `datacarbu_lecture`, chaque requête dans une transaction `READ ONLY` avec `statement_timeout` de 5 s ; en plus, `sql-guard.ts` refuse tout ce qui n'est pas un SELECT unique et limite le nombre de lignes.
- **INV-4, validation humaine** : `draft-alert` n'envoie ni n'écrit rien ; le brouillon porte le statut `en_attente_validation`.
- **INV-5, prévision honnête** : la table `prevision` ne stocke pas la comparaison avec la référence naïve. Règle provisoire : `read-forecasts` ne renvoie `utilisableEnAlerte: true` que si la confiance est « élevée ».
- **INV-2, stations fermées** : les fermetures (travaux, arrêt) viennent du fichier quotidien du ministère, collecté par le collecteur (migration 09, vue `v_fermeture_en_cours`, journal `MINEFI_FERMETURES`). Elles ne sont dites « connues » que si une collecte des fermetures a réussi depuis moins de 3 jours ; sinon `fermee` vaut `null` (inconnu), jamais `false`, et l'agent doit le dire. `get-live-prices` lit en plus les horaires publiés (jour fermé, créneaux) ; il marche sans base, avec des fermetures « inconnues ».
- **INV-2, données à jour** : un prix de plus de 48 h est marqué `perime` ; une station fermée ou en rupture est signalée et placée en fin de liste, jamais masquée.

- **Nombre d'étapes** : 6 pour le superviseur, 8 pour chaque agent spécialisé (`maxSteps`).
- **Budget d'outils** : 15 appels au maximum par question, tous agents confondus ; au-delà, l'appel est bloqué et l'agent doit répondre avec ce qu'il a.
- **Pas de relance inutile** : un outil en erreur de configuration (base non configurée, accès refusé) est bloqué dès le 1er échec ; une autre erreur, après 2 échecs. L'agent doit alors dire que la donnée manque.
- **Traçabilité** : chaque appel d'outil, y compris ceux des sous-agents, est enregistré pour la question en cours.
- **Coût** : jetons d'entrée et de sortie de **tous** les appels au modèle (superviseur et agents spécialisés), convertis en euros avec un tarif configurable.

- **Heures** : la base stocke les dates à l'heure de Paris sans fuseau (comme le collecteur). Elles sont lues comme telles quel que soit le fuseau du serveur (le conteneur Coolify est en UTC) et renvoyées aux agents avec leur décalage (`2025-10-08T00:00:00+02:00`). Le flux en direct est appelé avec `timezone=Europe/Paris`.

## Configuration

Variables d'environnement, à définir dans Coolify (jamais dans le dépôt) :

- `MASTRA_DATABASE_URL_LECTURE` : chaîne de connexion du compte `datacarbu_lecture`.
- `MASTRA_INTERNAL_TOKEN` : jeton partagé avec l'API Carbulis, 32 caractères minimum (par exemple `openssl rand -base64 32`). Sans lui, le serveur refuse de démarrer.
- `LLM_API_KEY` : clé de l'API Mistral (déjà listée dans `.env.example`).
- `MASTRA_MODEL_ID` (facultatif) : modèle utilisé, par défaut `mistral/mistral-small-latest`.
  Le fournisseur se change avec cette seule variable (la clé reste `LLM_API_KEY`). Exemple gratuit sans carte : Groq, `MASTRA_MODEL_ID=groq/openai/gpt-oss-120b` (quotas limités, à vérifier chez Groq).
- Vérifier le filtre de thème avec le vrai modèle : `npx tsx --env-file-if-exists=.env scripts/check-topic-guard.ts` (13 questions, n'affiche que les verdicts).
- Écrire la clé sans l'afficher : copier la clé, puis `bash apps/mastra/scripts/set-llm-key.sh` (la clé n'est jamais affichée).
- `MASTRA_PRICE_INPUT_EUR_PER_MTOK`, `MASTRA_PRICE_OUTPUT_EUR_PER_MTOK` (facultatif) : tarif par million de jetons. Les valeurs par défaut (0,10 € et 0,30 €) sont **à confirmer** sur la page de tarifs de Mistral.

## Points à valider avec Manelle

- **INV-5, limite connue** (validée avec Manelle le 16/12/2026) : la confiance de la prévision dépend seulement du nombre de jours utilisés et de la largeur de l'intervalle, pas d'une comparaison avec la référence naïve. La règle « confiance élevée » est prudente mais provisoire : INV-5 ne sera vraiment tenu qu'avec un test rétrospectif contre la référence naïve (OKR-3).
- **Collecte** : toutes les 30 minutes (confirmé par Manelle), d'où le réglage par défaut de `collection-monitoring`.
- **Limite de lignes du compte en lecture seule** : déjà appliquée côté outil (200 lignes) ; à doubler côté base si souhaité.
- **Heure des prix du flux** : les dates de mise à jour arrivent avec `+00:00` alors qu'elles semblent être en heure de Paris ; l'âge d'un prix peut être décalé d'une heure. Sans effet sur le seuil de 48 h.
- **Mémoire des agents** : pas encore ajoutée. Elle demande une base où écrire, alors que les agents n'ont qu'un compte en lecture seule, et la durée de conservation est une question ouverte du PRD (OQ-10, Karim). À trancher avant de l'activer.
- **Stockage des workflows en pause** : pour l'instant en mémoire. Un rapport en attente de validation est perdu si le serveur redémarre. Un stockage durable demande un compte de base autorisé à écrire (par exemple un schéma `mastra` séparé), alors que les agents n'ont que la lecture seule (INV-3). À décider avec l'équipe.
- **Planification** : le déclenchement chaque semaine (rapport) et chaque jour (surveillance) se fera par une tâche planifiée Coolify, une fois le serveur Mastra en place.
