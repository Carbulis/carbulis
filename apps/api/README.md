# API DATACarbu

API REST en **lecture seule** entre l'interface et la base. L'interface ne se connecte jamais à la base : tout passe ici.
Python 3.12, FastAPI. Documentation interactive : `/docs`.

## Routes

| Route | Accès | Contenu |
|---|---|---|
| `GET /sante` | publique | base joignable, statut et âge de la dernière collecte |
| `GET /v1/carburants` | clé | liste des carburants |
| `GET /v1/stations/proches?lat=&lon=&carburant=gazole&rayon_km=10&limite=20` | clé | stations les moins chères dans le rayon, avec date de chaque prix ; **ruptures en cours listées à part, jamais classées** |
| `GET /v1/stations/{id}` | clé | derniers prix par carburant (avec date), ruptures, horaires de la semaine |
| `GET /v1/prix/historique?carburant=&jours=30` | clé | prix moyen par jour et nombre de stations qui le fondent |
| `GET /v1/previsions?carburant=gazole` | clé | dernière prévision à 7 jours (estimation non officielle, intervalle à 80 %) ; 404 si les données sont insuffisantes |
| `POST /v1/agent/question` | clé | question à l'agent superviseur Mastra : `{"question": "..."}` → réponse, outils appelés, coût |
| `POST /v1/rapports` | clé | lance le rapport hebdomadaire : `{"code_departement","carburant","semaine_du"}` → brouillon **en attente de validation** (le client est celui de la clé) |
| `POST /v1/rapports/{run_id}/decision` | clé | `{"decision": "valider\|modifier\|refuser", "relecteur", "texte_modifie?", "note?"}` ; « modifier » exige `texte_modifie` |

Les trois routes `POST` relaient vers le serveur Mastra interne (jamais appelé par le navigateur). Sans `MASTRA_URL`, elles répondent 503 ; si Mastra est en panne, 502 sans détail. Le reste de l'API reste en lecture seule.

Bornes : rayon 100 km au plus, 50 stations au plus, 90 jours d'historique au plus. Les prix signalés comme anomalies (`est_anomalie`) ne sont jamais renvoyés.

Dates : la base stocke ses `TIMESTAMP` à l'heure de Paris sans fuseau (collecteur). L'API les renvoie avec leur décalage (`2025-10-08T00:00:00+02:00`, changement d'heure compris) et ouvre ses sessions en `Europe/Paris` (`current_date` de l'historique), quel que soit le fuseau du serveur ou du conteneur.

## Accès : clients pilotes seulement

Chaque client reçoit sa propre clé, à envoyer dans l'en-tête `X-API-Key`. Sans clé valide : 401. L'environnement ne contient que l'**empreinte SHA-256** des clés, jamais les clés.

Créer une clé pour un client (affichée une seule fois) :

```
cd apps/api
python -m app.auth NOM_DU_CLIENT
```

La commande affiche la clé à transmettre au client et la ligne à ajouter à `API_KEYS` dans Coolify. Pour retirer l'accès d'un client : supprimer sa ligne de `API_KEYS` et redéployer.

## Configuration (variables d'environnement, valeurs dans Coolify, jamais dans Git)

| Variable | Rôle |
|---|---|
| `DATACARBU_API_DSN` | connexion de la base avec le compte **`datacarbu_lecture`** (SELECT seulement, créé par `db/migrations/03_comptes.sql`) |
| `API_KEYS` | `client1:empreinte1,client2:empreinte2` |
| `MASTRA_URL` | adresse interne du serveur Mastra (ex. `http://mastra:4111`), facultative |
| `MASTRA_INTERNAL_TOKEN` | jeton partagé avec Mastra (32 caractères au moins) ; va avec `MASTRA_URL` |
| `CORS_ORIGINS` | adresses autorisées à appeler l'API depuis un navigateur, séparées par des virgules (vide : aucune) |
| `AGENT_RATE_PER_MINUTE` | questions à l'agent IA par client et par minute (défaut 10) ; au-delà, réponse 429 avec `Retry-After` |
| `AGENT_RATE_PER_DAY` | idem par 24 h (défaut 200). Compteur en mémoire : propre à chaque processus, remis à zéro au redémarrage |

## Mise en place dans Coolify

1. Base : lancer `db/migrations/08_previsions_api.sql` (déjà dans `run_all.sql`), puis choisir le mot de passe : `\password datacarbu_lecture`.
2. Nouvelle application depuis ce dépôt, *Base Directory* `/apps/api`, type *Dockerfile*, port 8000.
3. Renseigner les variables ci-dessus.
4. Vérification de santé : `/sante`.

## Garde-fous

- Session de base en lecture seule et délai maximal de 10 s par requête.
- Paramètres bornés et validés avant toute requête ; SQL toujours paramétré.
- Le message d'erreur d'une base indisponible ne révèle aucune adresse ni aucun identifiant.

Limites connues : toute clé valide peut lancer un rapport pour son client et décider d'un rapport dont elle connaît l'identifiant (pas de rôle « relecteur » distinct) ; pas de limitation du nombre d'appels par client (à placer devant l'API dans Coolify si besoin) ; pas de journal des appels par client.

## Tests

```
pip install -r requirements-dev.txt
pytest                                   # accès et validation, sans base
DATACARBU_TEST_DSN='postgresql://…/datacarbu_test' pytest     # + routes sur un vrai PostgreSQL
```

La base de test doit s'appeler `*_test` : les tests recréent le schéma.
