---
title: "Product brief DATACarbu - version produite par l'agent analyste (Mary), non relue"
template: brief
status: draft-IA-brut
created: 2026-12-15
sources:
  - brief du projet DATACarbu (UFR Ingémédia), contexte et étapes 1 à 9
  - _bmad-output/brainstorming-plateforme-datacarbu/ideas.md (58 entrées)
note: "Texte tel que proposé par l'IA. Aucune correction humaine. Les corrections sont dans 01b et dans le journal."
---

# Product brief DATACarbu

## Executive summary
DATACarbu transforme les prix publics des carburants en décisions chiffrées pour les clients de Routalis : où faire le plein, quand, et combien cela fait économiser. Le produit s'adresse d'abord aux gestionnaires de flotte, puis aux conducteurs. Il repose sur une base PostgreSQL de référence, une collecte automatisée, une prévision à 7 jours et des agents IA. La première version vise à convaincre le comité de direction que la donnée publique peut devenir un produit vendable.

## Problem
Le carburant est le premier poste de dépense des clients de Routalis, devant l'entretien et l'assurance. Les gestionnaires de flotte voient les prix varier sans savoir où ni quand agir. Les prix publics existent déjà, mais ils sont bruts : personne ne les transforme en recommandation chiffrée pour une flotte donnée. Aujourd'hui, un gestionnaire fait le plein au hasard ou par habitude, et ne peut pas prouver à sa direction qu'il pilote ce coût.

## Solution
Une plateforme web qui, pour une flotte et un territoire, affiche : les stations les plus intéressantes en tenant compte du détour, une économie estimée sur le mois, une alerte quand une hausse est prévue, et un rapport mensuel prêt à transmettre. Un accès simple pour le conducteur à l'arrêt. Les agents IA proposent, un humain valide tout message adressé à un client.

## What makes it different
Les applications grand public listent les prix. DATACarbu relie les prix, les trajets de la flotte et une estimation d'économie, avec l'historique complet des prix depuis 2026. L'avantage réel, à ce stade, est l'historique propre et la qualité de la donnée ; la prévision n'est un atout que si elle bat la référence simple (« prix de demain = prix d'aujourd'hui »).

## Who it serves
- **Gestionnaire de flotte** (bureau) : veut un chiffre à transmettre à sa direction et des écrans riches mais lisibles.
- **Conducteur professionnel** (route) : cherche la bonne station en moins de dix secondes, à l'arrêt, souvent en plein soleil.
- **Chargé de clientèle Routalis** : veut répondre à un client avec un chiffre daté.
- Direction et CTO de Routalis : jugent la valeur du produit.

## Success criteria
- Un gestionnaire pilote trouve sa recommandation en moins de 30 secondes.
- Une économie moyenne de 3 % sur la dépense carburant des clients pilotes.
- Le modèle de prévision a une erreur (MAE) inférieure à celle de la référence naïve.
- 80 % des clients pilotes utilisent la plateforme chaque semaine.
- Le comité de direction valide la poursuite du projet.

## Scope
**Version 1 :** recherche et classement de stations, indicateur d'économie, alerte de hausse à 7 jours par département, rapport mensuel, accès conducteur simplifié, tableau de bord gestionnaire.
**Hors version 1 :** transactions des cartes carburant, paiement, application mobile native, couverture hors France.

## Vision
Une offre de services de pilotage du carburant pour toutes les flottes, avec des agents qui conseillent et préparent les actions que l'humain valide.
