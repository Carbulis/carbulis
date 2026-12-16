---
title: "Product brief DATACarbu - v3 alignée sur les Livrables 9 et 10 et sur la conception des agents"
template: brief
status: draft-v3 (à valider par le groupe, puis par Inès, Karim et Léa)
created: 2026-12-15
base: 03_product_brief_v2_interactif.md
sources: Livrable 9 (noms), Livrable 10 (dossier utilisateurs), dossier « Les agents IA sur le papier »
---

# Product brief DATACarbu

Légende : **[À VALIDER]** = point à trancher par le groupe ou un validateur ; **[HYPOTHÈSE]** = à confirmer par de vrais entretiens ; **[L10]** = repris du Livrable 10 (profils types, non confirmés par des clients réels).

## Executive summary
DATACarbu est le projet interne de Routalis pour transformer les prix publics des carburants en aide à la décision pour ses clients : où faire le plein, avec quel gain net, et quand une dérive de coûts exige d'agir. Le nom de plateforme recommandé est **Carbulis** (Livrable 9, vérification officielle à l'INPI à faire). Trois utilisateurs sont servis : le conducteur, le gestionnaire de flotte (cible principale) et la chargée de clientèle de Routalis. Le prototype couvre les six fonctions « Must » du Livrable 10, qui reposent sur des données et des calculs, sans prédiction par IA. Il doit permettre au comité de direction de juger si la donnée publique, croisée avec les transactions des cartes, peut devenir un produit.

## Problem
Le carburant est le premier poste de dépense des clients de Routalis, devant l'entretien et l'assurance (brief du projet). Routalis gère plus de 38 000 véhicules pour 2 400 entreprises clientes.
Les prix sont publics mais bruts : stations fermées, ruptures et prix aberrants sont mêlés aux relevés valides.
Les entretiens exploratoires **[L10]** corrigent trois hypothèses de départ :
- le conducteur ne cherche pas le prix le plus bas, mais le meilleur compromis entre prix, détour et temps ;
- le gestionnaire veut être alerté plutôt que d'ouvrir un tableau de bord chaque jour, et il découvre les dérives en fin de mois ;
- la chargée de clientèle n'a aucun chiffre à montrer quand les clients appellent après une hausse.
**[HYPOTHÈSE]** Ces constats viennent de profils types et d'entretiens exploratoires : ils restent à confirmer avec de vrais clients.

## Solution
Une plateforme web et mobile qui répond à trois besoins :
1. au conducteur : les trois meilleures stations sur son trajet, avec le gain net en euros, le détour et l'heure de mise à jour du prix ;
2. au gestionnaire : ses règles (détour maximum, stations autorisées), une alerte quand ses coûts dérivent, et la comparaison de chaque plein au prix local ;
3. à la chargée de clientèle : une vue client sur une page, lisible pendant l'appel.
Les calculs sont exacts et reproductibles. L'intelligence artificielle ne décide pas du bon plein ni de l'alerte. Un seul agent est envisagé, l'« Analyste d'écarts » : il explique un surcoût en lecture seule, sous réserve d'une user story à valider **[À VALIDER, Léa]**. Un humain valide tout texte rédigé adressé à un client.

## What makes it different
**[HYPOTHÈSE]** L'avantage possible est de calculer un gain net (prix, détour, règles du client) et de distinguer, dans une dérive, la part due au marché et la part due aux choix de station. Nous n'avons pas étudié les offres concurrentes ; avant de présenter cela comme un avantage, il faut comparer au moins deux services existants. Le Livrable 9 cite deux services proches (comparateur de prix, recherche de la station la moins chère sur un trajet) **[À VALIDER]**.
Ce que nous pouvons déjà affirmer : l'historique du premier semestre 2026 est chargé et normalisé, et le chargement est rejouable pour l'historique complet.

## Who it serves
Profils types **[L10]**, à confirmer par des entretiens clients :
- **Julien, 34 ans, conducteur** (chauffeur-livreur, PME de messagerie) : consulte à l'arrêt, avec environ deux minutes et un réseau irrégulier ; ne veut pas perdre son créneau de livraison.
- **Nathalie, 49 ans, gestionnaire de flotte** (PME du BTP, 85 véhicules) : consacre environ 30 minutes par semaine à la flotte ; veut anticiper le budget et expliquer les écarts à sa direction.
- **Camille, 29 ans, chargée de clientèle Routalis** (environ 180 comptes) : répond à une trentaine d'appels par jour ; pour les petits clients qui ne se connectent pas, c'est elle qui fait l'interface.
Décideurs et validateurs, qui ne sont pas des utilisateurs : Antoine Mercier (direction générale), Inès Garnier (CTO), Karim Haddad (R&D Data et IA), Léa Fontaine (produit et design).

## Success criteria
Exigences sourcées du brief : station trouvée en moins de dix secondes ; prévision comparée à la référence simple (MAE ou RMSE), résultat publié même défavorable ; RGAA respecté ; maquettes testées avec au moins cinq personnes.
Critères d'acceptation des six fonctions « Must » **[L10]** : détour de 3 km au plus (paramétrable) et stations qui acceptent la carte Routalis ; chaque prix horodaté, prix de plus de 24 h exclu ; station hors liste jamais proposée, modifications historisées ; alerte à seuil paramétrable, une par semaine au plus, qui distingue marché et choix de station ; comparaison à la médiane des stations à 5 km le même jour ; vue client affichée en moins de 5 secondes.
Seuils proposés lors de la séance interactive **[choix simulé, à valider par Inès, Léa et Karim]** : économie positive sur une flotte type en simulation, avec méthode écrite ; trois testeurs réels pour « Passable », cinq pour « Bon ».
Aucun pourcentage d'économie ni taux d'usage n'est fixé avant d'avoir un chiffre issu des données.

## Scope
**Version 1 (prototype) :** les six fonctions « Must » du Livrable 10 (US1 à US6).
**Après le prototype :** rapport mensuel PDF et tendance des prix à 2 à 4 semaines (Should) ; signalement d'un prix erroné (Could) ; agent « Analyste d'écarts », conditionnel à une user story à valider.
**Hors périmètre :** paiement depuis l'application (Won't), application mobile native, couverture hors France.
**Contraintes déjà arrêtées par Routalis :** PostgreSQL, Mastra pour les agents et workflows, un VPS géré avec Coolify ou Dokploy, GitHub pour le code. Un agent qui ne sert aucun cas d'usage identifié n'entre pas dans le prototype.

## Vision
Une offre de pilotage du carburant pour les flottes : des faits constatés d'abord, des alertes utiles, et des agents qui préparent des explications que l'humain relit.

## Questions ouvertes
- Les transactions des cartes Routalis (pleins, stations, dates) sont-elles disponibles et rattachées aux véhicules ? Le Livrable 10 les suppose disponibles. **[À VALIDER auprès d'Inès]**
- Où trouver la liste des stations qui acceptent la carte Routalis, et comment calculer le détour (source de trajet) ? **[À VALIDER auprès de Karim]**
- Qui sont les clients pilotes, avec quel délai ? Quelle couverture géographique pour le prototype ?
- Quelles obligations de protection des données s'appliquent aux données de flotte et de conducteurs ? (aucune obligation n'est supposée ici)
- Une alerte automatique à texte fixe est-elle un « message » soumis à validation humaine ? **[À VALIDER, Léa et Karim]**
