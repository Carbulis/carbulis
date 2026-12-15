# Carbulis (projet DATACarbu)

Plateforme qui aide les gestionnaires de flottes à **réduire leurs dépenses de carburant** en s'appuyant sur les prix publics des carburants en France.

Projet réalisé dans le cadre du master DASI (UFR Ingémédia, Université de Toulon).

> **État du projet : en construction.** Pour l'instant, le site affiche une page « en construction ». Les fonctionnalités arrivent étape par étape.

## Ce que fera la plateforme

- Collecter automatiquement les prix des carburants (données ouvertes, mises à jour toutes les 10 minutes).
- Recommander la station la plus intéressante selon les règles de chaque client.
- Alerter quand les dépenses dérivent.
- Offrir une vue simple pour les conducteurs, les gestionnaires et les chargés de clientèle.

## Organisation du dépôt

Ce dépôt est un **monorepo** : tout le projet est au même endroit.

| Dossier | Contenu |
|---|---|
| `apps/web` | Site web (pour l'instant, la page « en construction ») |
| `apps/api` | API de la plateforme (à venir) |
| `apps/mastra` | Workflows et agents IA, avec Mastra (à venir) |
| `services/collector` | Chargeur de données des prix (Python) |
| `packages/shared` | Code partagé (types, schéma) |
| `db/migrations` | Évolutions de la base PostgreSQL |
| `docs/` | Documentation du projet |
| `.github/` | Règles de relecture et contrôles de sécurité automatiques |

Les dossiers marqués « à venir » seront créés quand le travail correspondant commencera.

## Technologies

PostgreSQL · TypeScript (API, interface, Mastra) · Python (collecte des données) · Docker · Coolify sur un serveur VPS · GitHub.

## Travailler sur le projet

1. Ne **jamais** pousser directement sur `main`.
2. Crée une branche, fais tes modifications, ouvre une **pull request**.
3. Un **autre membre** de l'équipe relit et approuve avant la fusion.
4. Une fois fusionnée sur `main`, la modification est **déployée automatiquement** par Coolify.

## Sécurité : règles à respecter

- **Aucun secret dans le dépôt** : pas de mot de passe, de clé d'API, de clé SSH ni d'adresse de serveur.
- Les valeurs secrètes se trouvent dans Coolify (variables d'environnement). Le fichier `.env.example` ne liste que les **noms** des variables, sans valeurs.
- Un contrôle automatique (gitleaks) analyse chaque pull request et bloque la fusion si un secret ou une adresse IP de serveur est détecté.
- Si tu as commis un secret par erreur : **change-le immédiatement** (il est considéré comme compromis), puis préviens l'équipe.

## Équipe

- Manelle MAYI : à compléter avec les autres membres de l'équipe.
- Relecture : professeurs en lecture seule.

## Données

Les prix des carburants proviennent du jeu de données public « Prix des carburants en France – Flux instantané » (data.gouv.fr), sous Licence Ouverte (Etalab).
