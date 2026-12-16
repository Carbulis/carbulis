# Répartition des tâches — Carbulis (DATACarbu)

Mise à jour : 16 décembre 2026 (avancement de Flora coché le 16/12 en fin de journée).
Base : le cahier des charges du directeur général de Routalis (points 1 à 3 et livrables 20 à 22).

## Déjà fait

- Base PostgreSQL : scripts `db/migrations` (00 à 06), comptes inclus.
- Chargeur Python des prix : `services/collector/charger_donnees.py` (lancé à la main, pas planifié).
- Documents de conception : PRD, architecture, charte UX, runbook (`docs/`).
- Prototype d'interface dans le dépôt `carbulis.github.io` : carte, classement, prévision, simulateur, validation, avec des données de démonstration.
- Contrôles de sécurité : gitleaks et script contre les adresses de serveur.

## Manelle : données, collecte et API

### Point 1 : collecte automatisée (`services/collector`)

- [ ] Transformer `charger_donnees.py` en service.
- [ ] Planifier l'exécution toutes les 30 minutes (tâche planifiée Coolify).
- [ ] Idempotence : insérer un prix seulement s'il a changé depuis le dernier relevé.
- [ ] Robustesse : erreurs réseau, délais d'attente, nouvelles tentatives, stations ou communes inconnues. Une erreur ne bloque jamais les collectes suivantes.
- [ ] Table de journal : date, durée, lignes reçues, insérées, ignorées, statut, message d'erreur.
- [ ] Recalcul quotidien du modèle de prévision et alimentation de la table des prévisions.

### API REST et accès (`apps/api`)

- [ ] API REST entre l'interface et les données (l'interface ne se connecte jamais à la base).
- [ ] Gestion d'accès : plateforme ouverte aux clients pilotes, pas au monde entier.
- [ ] Compte en lecture seule pour les agents (SELECT uniquement, nombre de lignes limité), à fournir à Flora.
- [ ] Déploiement de la collecte et de l'API dans Coolify.

### Livrables

- [ ] 21 : URL de la plateforme et identifiants de démonstration.
- [ ] 22 : documentation technique et guide utilisateur d'une page (PDF).

## Flora : agents IA avec Mastra (`apps/mastra`)

### Point 2

- [x] Au moins 5 outils, chacun avec un schéma d'entrée et de sortie typé et une description claire : requête SQL en lecture seule, prix en temps réel, géocodage d'une adresse, stations proches, lecture des prévisions, préparation d'une alerte (jamais exécutée sans validation humaine).
- [ ] Au moins 3 agents, dont un superviseur qui confie chaque demande à l'agent le plus compétent (instructions, outils, mémoire). _Fait sauf la mémoire : stockage en écriture et durée de conservation à décider (OQ-10)._
- [x] Au moins 2 workflows, par exemple le rapport hebdomadaire client avec pause pour validation humaine, et la surveillance quotidienne de la collecte.
- [x] Garde-fous : aucune écriture ni aucun envoi sans validation humaine, nombre maximal d'étapes par agent, traçabilité de chaque appel d'outil, suivi du coût en jetons.
- [ ] Évaluation : 20 questions dont la réponse est connue (réponse juste, bons outils appelés, temps, coût), agent unique contre système à plusieurs agents. _En cours : `pnpm evaluate`, 12 questions sur 20 passées deux fois ; les 8 autres attendent l'accès à la base._
- [ ] Déploiement du serveur Mastra dans Coolify, accessible uniquement à la plateforme. Mastra Studio n'est jamais exposé publiquement. _Serveur et Dockerfile prêts (`apps/mastra`), à déployer._
- [ ] Bonus : exposer les outils sous forme de serveur MCP.

### Livrable

- [ ] 20 : grille d'évaluation des agents (20 questions), au format Excel. _Grille prête, en cours de remplissage._

## En commun : la plateforme (`apps/web`)

Limitée aux user stories « Must have », fidèle aux maquettes. Tout écart avec les maquettes est justifié.

Manelle :

- [ ] Carte des stations avec le prix de chaque carburant et sa date de mise à jour.
- [ ] Station la moins chère dans un rayon donné, avec ruptures et horaires.
- [ ] Historique des prix et prévision à 7 jours.
- [ ] Simulateur d'économies pour une flotte de N véhicules.
- [x] Reprise du prototype de `carbulis.github.io` dans `apps/web` (PR de reprise ; branchement sur l'API par les variables de construction, à renseigner dans Coolify).

Flora :

- [ ] Espace de discussion avec l'agent superviseur.
- [ ] Écran de validation des actions proposées par les agents.

## Ordre conseillé

1. Manelle : collecteur et journal, puis API (cela débloque le reste).
2. Flora : outils Mastra sur le compte en lecture seule, puis agents et workflows.
3. Ensemble : interface branchée sur l'API et sur l'agent superviseur.
4. Évaluation, déploiement, guide utilisateur et documentation.

## Règles de travail

- Ne jamais pousser directement sur `main` : une branche par tâche, une pull request, relecture par l'autre personne.
- Aucun secret dans le dépôt.
