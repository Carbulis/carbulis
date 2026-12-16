---
title: "Product brief DATACarbu - v2 après séance interactive (réponses simulées)"
template: brief
status: draft-v2 (réponses simulées par Claude, à valider par Manelle et le groupe)
created: 2026-12-15
base: 01b_product_brief_corrige.md
séance: 03_seance_interactive_questions_reponses.md
journal: 05_journal_des_modifications.md
---

# Product brief DATACarbu

Légende : **[À VALIDER]** = point sur lequel le groupe doit trancher ; **[HYPOTHÈSE]** = à confirmer par les entretiens de l'étape 4.

## Executive summary
DATACarbu est le projet interne de Routalis pour transformer les prix publics des carburants en aide à la décision pour ses clients : où faire le plein, quand, et quelle économie attendre. La cible principale est le gestionnaire de flotte ; le conducteur est le deuxième utilisateur. Le produit s'appuie sur une base PostgreSQL qui garde l'historique complet des prix, sur une collecte automatisée par API, et sur des analyses dont la prévision à 7 jours, qui n'est retenue que si elle fait mieux qu'une référence simple. La première version doit permettre au comité de direction de juger si la donnée publique peut devenir un produit.

## Problem
Le carburant est le premier poste de dépense des clients de Routalis, devant l'entretien et l'assurance (brief du projet). Routalis gère plus de 38 000 véhicules pour 2 400 entreprises clientes ; les gestionnaires lui demandent de plus en plus de les aider à piloter ce coût : où, quand, à quel prix, et comment anticiper les hausses.
Les prix sont publics, mais bruts : stations fermées, ruptures et prix aberrants sont mêlés aux relevés valides.
**[HYPOTHÈSE]** Les gestionnaires n'ont pas aujourd'hui de moyen simple de prouver à leur direction qu'ils pilotent le coût du carburant. À confirmer en entretien : nous ne l'avons pas observé.

## Solution
Une plateforme web qui répond à trois questions pour une flotte et un territoire : où faire le plein, quand, et quelle économie c'est. Les agents IA proposent des recommandations ; un humain valide tout message adressé à un client.
Le périmètre du prototype se limite aux fonctions « Must have » des user stories (étape 4). Candidates pour ce périmètre, à trancher après les entretiens **[À VALIDER]** :
1. recherche de stations par carburant et territoire, avec la date du relevé ;
2. une économie estimée, dont la méthode de calcul est écrite et vérifiable ;
3. une alerte de hausse, seulement si le modèle bat la référence « prix de demain = prix d'aujourd'hui » (étape 2).
Le classement par coût de détour et le rapport mensuel sont reportés : ils demandent des trajets de flotte ou des données de dépense que nous n'avons pas confirmés.

## What makes it different
**[HYPOTHÈSE]** L'avantage possible est de relier les prix à la situation d'une flotte, avec un historique propre et daté. Nous n'avons pas étudié les offres concurrentes ; avant de présenter ce point comme un avantage, il faut comparer au moins deux services existants **[À VALIDER]**.
Ce que nous pouvons déjà affirmer : l'historique du premier semestre 2026 est chargé et normalisé, et le chargement est rejouable pour l'historique complet.

## Who it serves
Utilisateurs (profils de l'étape 4, à valider par entretiens) :
- **Gestionnaire de flotte**, au bureau : écrans riches en données mais lisibles.
- **Conducteur professionnel**, sur la route : consulte à l'arrêt, souvent en plein soleil ; doit trouver la bonne station en moins de dix secondes.
- **Chargé de clientèle Routalis** : s'appuie sur la plateforme pour répondre à un client.
Décideurs et validateurs, qui ne sont pas des utilisateurs du produit : Antoine Mercier (direction générale), Inès Garnier (CTO), Karim Haddad (R&D Data et IA), Léa Fontaine (produit et design).

## Success criteria
Exigences sourcées du brief : station trouvée en moins de dix secondes ; prévision comparée à la référence simple (MAE ou RMSE), résultat publié même défavorable ; RGAA respecté ; maquettes testées avec au moins cinq personnes.
Seuils proposés lors de la séance **[choix simulé, à valider par Inès, Léa et Karim]** :
- économie : positive sur une flotte type en simulation, avec méthode écrite (le montant sera lu dans le calcul de l'étape 2, pas fixé ici) ;
- usage : au moins trois testeurs réels pour Passable, cinq pour Bon ;
- prévision : retirée si elle ne fait pas mieux que la référence.
Aucun pourcentage d'économie ni taux d'usage n'est fixé avant d'avoir un chiffre issu des données.

## Scope
**Version 1 (prototype) :** les fonctions « Must have » retenues après entretiens, parmi les trois candidates ci-dessus.
**Hors version 1 :** transactions des cartes carburant, paiement, application mobile native, couverture hors France, rapport mensuel, classement par détour.
**Contraintes déjà arrêtées par Routalis :** PostgreSQL, Mastra pour les agents et workflows, un VPS géré avec Coolify ou Dokploy, GitHub pour le code. Un agent qui ne sert aucun cas d'usage identifié n'entre pas dans le prototype.

## Vision
Une offre de pilotage du carburant pour les flottes, où des agents préparent des actions que l'humain valide.

## Questions ouvertes
- Routalis détient-elle les transactions de ses cartes carburant, et peut-on les croiser avec les prix publics ? **[À VALIDER auprès d'Inès]**
- Qui sont les clients pilotes, avec quel délai ?
- Quelle couverture géographique pour le prototype : France entière ou départements pilotes ?
- Quelles obligations de protection des données s'appliquent aux données de flotte ? (aucune obligation n'est supposée ici)
