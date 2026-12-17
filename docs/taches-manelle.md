# Tâches de Manelle : données, collecte et API

Reprises de la répartition du dépôt Carbulis/carbulis (docs/repartition-des-taches.md).

## Point 1 : collecte automatisée (services/collector)

- [ ] Transformer charger_donnees.py en service.
- [ ] Planifier l'exécution toutes les 30 minutes (tâche planifiée Coolify).
- [ ] Idempotence : insérer un prix seulement s'il a changé depuis le dernier relevé.
- [ ] Robustesse : erreurs réseau, délais d'attente, nouvelles tentatives, stations ou communes inconnues. Une erreur ne bloque jamais les collectes suivantes.
- [ ] Table de journal : date, durée, lignes reçues, insérées, ignorées, statut, message d'erreur.
- [ ] Recalcul quotidien du modèle de prévision et alimentation de la table des prévisions.

## API REST et accès (apps/api)

- [ ] API REST entre l'interface et les données (l'interface ne se connecte jamais à la base).
- [ ] Gestion d'accès : plateforme ouverte aux clients pilotes, pas au monde entier.
- [ ] Compte en lecture seule pour les agents (SELECT uniquement, nombre de lignes limité), à fournir à Flora.
- [ ] Déploiement de la collecte et de l'API dans Coolify.

## Livrables

- [ ] 21 : URL de la plateforme et identifiants de démonstration.
- [ ] 22 : documentation technique et guide utilisateur d'une page (PDF).

## Plateforme (apps/web), partie Manelle

- [x] Carte des stations avec le prix de chaque carburant et sa date de mise à jour.
- [x] Station la moins chère dans un rayon donné, avec ruptures et horaires.
- [x] Historique des prix et prévision à 7 jours.
- [x] Simulateur d'économies pour une flotte de N véhicules.
- [ ] Reprise du prototype de carbulis.github.io et branchement sur l'API.
