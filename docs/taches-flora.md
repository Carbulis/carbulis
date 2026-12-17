# Tâches de Flora : agents IA avec Mastra

Reprises de la répartition du dépôt Carbulis/carbulis (docs/repartition-des-taches.md).

## Point 2 : agents IA (apps/mastra)

- [ ] Au moins 5 outils, chacun avec un schéma d'entrée et de sortie typé et une description claire : requête SQL en lecture seule, prix en temps réel, géocodage d'une adresse, stations proches, lecture des prévisions, préparation d'une alerte (jamais exécutée sans validation humaine).
- [ ] Au moins 3 agents, dont un superviseur qui confie chaque demande à l'agent le plus compétent (instructions, outils, mémoire).
- [ ] Au moins 2 workflows, par exemple le rapport hebdomadaire client avec pause pour validation humaine, et la surveillance quotidienne de la collecte.
- [ ] Garde-fous : aucune écriture ni aucun envoi sans validation humaine, nombre maximal d'étapes par agent, traçabilité de chaque appel d'outil, suivi du coût en jetons.
- [ ] Évaluation : 20 questions dont la réponse est connue (réponse juste, bons outils appelés, temps, coût), agent unique contre système à plusieurs agents.
- [ ] Déploiement du serveur Mastra dans Coolify, accessible uniquement à la plateforme. Mastra Studio n'est jamais exposé publiquement.
- [ ] Bonus : exposer les outils sous forme de serveur MCP.

## Livrable

- [ ] 20 : grille d'évaluation des agents (20 questions), au format Excel.

## Plateforme (apps/web), partie Flora

- [ ] Espace de discussion avec l'agent superviseur.
- [ ] Écran de validation des actions proposées par les agents.

## Dépendance

- [ ] Récupérer auprès de Manelle le compte en lecture seule (SELECT uniquement) pour les outils.
