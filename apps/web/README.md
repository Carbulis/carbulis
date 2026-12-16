# Carbulis — pilotage carburant pour flottes professionnelles

Application web (React + TypeScript + Vite + Tailwind CSS v4, Leaflet/OpenStreetMap, Recharts, Lucide) construite sur les
**prix officiels des carburants** du ministère de l'Économie. Trois espaces : conducteur, gestionnaire de flotte, chargé de clientèle Carbulis.

## Démarrer

```bash
cd apps/web
npm install
npm run dev      # http://localhost:5173
npm test         # tests unitaires (calculs, classement, prévision)
npm run build    # production (dist/)
```

Comptes de démonstration (publics, **non sécurisés**) : voir l'écran de connexion
(`conducteur@…`, `flotte@…`, `clientele@carbulis.demo`).

## Déploiement

Dans le dépôt `Carbulis/carbulis` (dossier `apps/web`), déployé par Coolify depuis le `Dockerfile` (construction Node puis nginx), à chaque fusion sur `main`.
Variables de construction (publiques une fois l'interface compilée) : `VITE_DATACARBU_API_URL` et `VITE_DATACARBU_API_KEY`. L'ancien déploiement GitHub Pages (dépôt `carbulis.github.io`, archivé) n'est plus utilisé.

## Sources de données

| Source | Usage | Réalité |
|---|---|---|
| `prix-des-carburants-en-france-flux-instantane-v2` (data.economie.gouv.fr, Explore API v2.1) | Carte, classement, ruptures, horaires, moyennes | **Officielle**, rafraîchie toutes les 10 min, export JSON complet (≈ 1,8 Mo compressé) |
| `prix-carburants-quotidien` | Historique indicatif + base de prévision | **Officielle**, mais **un enregistrement par station et par carburant** (dernier prix), pas une série chronologique |
| Géoplateforme IGN `data.geopf.fr/geocodage` | Recherche d'adresse | Officielle, sans clé |
| `src/data/demo/*`, `features/validation/store.ts` (seed) | Clients, flottes, propositions | **Fictives**, toujours étiquetées « Données de démonstration » |

Vérifié : CORS ouvert (`Access-Control-Allow-Origin: *`), quota ≈ 50 000 requêtes/jour/IP (en-têtes `X-RateLimit-*`), aucune clé requise.
Le jeu instantané ne fournit **ni nom ni enseigne** de station. « Automate 24h/24 » = automate de paiement déclaré, pas station ouverte en continu.

L'application distingue toujours la **date de mise à jour du prix** (source) de l'**heure de récupération** (Carbulis). En cas d'échec de l'API : état d'erreur explicite, jamais de données fictives de remplacement.

## Architecture

```
src/
  services/api        client OpenDataSoft (erreurs, quota)
  services/fuel       stations (normalisation, cache 10 min), historique, géocodage
  services/forecasts  prévision 7 jours (régression pondérée amortie, intervalle 80 %)
  services/auth       AuthService (implémentation démo → à remplacer par un backend)
  services/agent      AgentService (mode démo → backend IA sécurisé)
  features/{driver,fleet,supervisor,validation,auth}
  components/{ui,map}  design system, carte Leaflet
  data/demo           données fictives uniquement
  utils               géo, horaires, classement, économies, formats
```

## Limites connues / backend nécessaire

- **Authentification** : démo côté navigateur, sans contrôle d'accès réel. Brancher un `AuthService` serveur (OIDC/cookie HttpOnly).
- **Historique** : la source n'archive pas. La courbe est reconstruite (prix moyen des relevés datés de chaque jour, avec effectif `n`) et comporte un biais de composition ; la confiance de la prévision est plafonnée à « moyenne ». Un collecteur backend (relevé périodique du flux instantané) est requis pour une vraie série.
- **Agent** : mode démonstration par règles, aucune IA connectée. Une IA réelle passerait par un backend détenant la clé.
- **Validation / rapports** : stockés dans `localStorage`. Aucun envoi externe n'existe ; un backend devra journaliser les décisions et exécuter les envois **uniquement après validation humaine**.
- **Données clients** : fictives.

## Design (charte Carbulis)

Thème sombre issu du moodboard : fond `#0B0F0D`, surfaces `#141A17` / `#1D2521`, texte `#F4F7F5` / `#A9B5AF`, un seul vert d'action `#35E08A`
(texte noir dessus), ambre `#F5B83D` (prix ancien), corail `#FF7A6B` (indisponible). Police Nunito, texte ≥ 16 px, cibles tactiles ≥ 48 px.
Les jetons sont définis dans `src/index.css` (`@theme`).
