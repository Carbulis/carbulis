---
title: "Séance interactive BMAD - questions des agents et réponses simulées"
created: 2026-12-15
---

# Séance interactive : Mary (analyste) et John (chef de produit)

**Attention.** Les réponses ci-dessous sont **écrites par Claude à la place de Manelle**, à sa demande. Ce ne sont pas des réponses de l'équipe ni des clients. Règles suivies :
- **[brief]** : la réponse vient du brief du projet (cité).
- **[choix simulé]** : décision prise par défaut faute de source ; à confirmer ou changer par le groupe ou les validateurs.
- **[ne sait pas]** : information absente ; elle devient une question ouverte, pas une réponse inventée.
Les questions suivent l'ordre de travail des gabarits BMAD (brief : problème, solution, différence, utilisateurs, succès, périmètre, vision ; PRD : problème et utilisateurs, parcours, périmètre, OKR, invariants, noms, épics, décisions différées). Les agents n'ont pas été relancés un par un : les questions sont celles que leurs gabarits demandent de poser.

## Mary, analyste : product brief

**M1. Quel problème, pour qui, et que coûte-t-il aujourd'hui ?**
Réponse : le carburant est le premier poste de dépense des clients de Routalis, devant l'entretien et l'assurance ; les gestionnaires demandent où, quand, à quel prix faire le plein et comment anticiper les hausses [brief]. Ce qu'ils font aujourd'hui, nous ne le savons pas [ne sait pas] : à vérifier en entretien.

**M2. Que construit-on, sous quelle forme ?**
Réponse : une plateforme web pour gestionnaires et conducteurs, appuyée sur la base PostgreSQL, la collecte par API, des analyses et des agents IA [brief]. Le prototype ne contient que les « Must have » [brief].

**M3. Pourquoi cela plutôt que les alternatives ?**
Réponse : nous n'avons pas comparé d'offres existantes [ne sait pas]. Atout réel démontrable : un historique normalisé et daté, chargé de façon rejouable [brief, étapes 1 et 2]. Action : comparer au moins deux services avant de parler de différence.

**M4. Qui est servi, et à quoi ressemble « réussi » pour eux ?**
Réponse : gestionnaire au bureau (écrans riches mais lisibles), conducteur à l'arrêt en plein soleil (station trouvée en moins de dix secondes), chargé de clientèle Routalis [brief, étape 4].

**M5. Quels signes concrets montreront que cela a marché ?**
Réponse : dix secondes pour trouver une station [brief] ; prévision comparée à la référence naïve avec MAE ou RMSE, résultat publié même défavorable [brief] ; RGAA respecté [brief] ; tests de maquettes avec au moins cinq personnes [brief]. Pour les autres seuils : [choix simulé], voir le PRD.

**M6. Qu'y a-t-il dans la version 1 et qu'est-ce qui n'y est pas ?**
Réponse : trois candidats : recherche de stations avec date du relevé ; économie estimée avec méthode écrite ; alerte de hausse conditionnelle à la prévision [choix simulé, cohérent avec le brief]. Hors v1 : détour, rapport mensuel, transactions de cartes, mobile natif, paiement [choix simulé].

**M7. Où cela peut-il aller ?**
Réponse : une offre de pilotage du carburant pour les flottes, avec des agents qui préparent des actions validées par un humain [brief, esprit de l'étape 4].

## John, chef de produit : PRD

**J1. Qui a le problème le plus fort, et qui n'est pas utilisateur ?**
Réponse : le gestionnaire de flotte [choix simulé : il rend des comptes à sa direction]. Non-utilisateurs : les particuliers, car les clients de Routalis sont des entreprises et des collectivités [brief, contexte].

**J2. Racontez le parcours principal de bout en bout.**
Réponse : le gestionnaire choisit territoire et carburant, lit l'économie estimée et sa méthode (UJ-1) ; le conducteur, à l'arrêt, choisit son carburant et voit la station avec la date du relevé (UJ-2) [choix simulé]. Les personas sont à nommer à l'étape 4 [brief].

**J3. Qu'attend-on ou assume-t-on être dedans, sans que ce soit le cas ?**
Réponse : on pourrait s'attendre à un rapport mensuel, à un classement par détour et à un lien avec les dépenses des cartes ; tout cela est reporté, faute de données confirmées [choix simulé].

**J4. Que doit prouver cette livraison, et qui juge ?** *(posée sans rien proposer)*
Réponse : que la donnée publique devient un produit utile ; le comité de direction juge, avec Inès, Karim et Léa comme validateurs [brief].

**J5. Voici des bandes proposées pour les OKR. Lesquelles retiens-tu ?**
Réponse : bandes retenues dans le PRD v2 ; seules celles tirées du brief sont sourcées, les autres sont des [choix simulé]. Plusieurs sont définies par rapport à un calcul de l'étape 2, pour ne pas inventer un chiffre.

**J6. Qu'est-ce qui doit toujours ou jamais être vrai ?** *(posée avant toute proposition)*
Réponse : toute date de relevé est visible ; une station fermée ou en rupture n'est jamais affichée comme disponible ; les agents et analyses n'utilisent qu'un compte en lecture seule [brief, étape 1] ; aucun message client sans validation humaine [brief, étape 4] ; l'interface respecte le RGAA [brief] ; aucun mot de passe dans le code ni dans l'historique Git [choix simulé, règle de sécurité du groupe].

**J7. Quels noms partagés, et où vit leur vérité ?**
Réponse : station, carburant, relevé de prix, rupture de stock, collecte, prévision dans PostgreSQL [étapes 1 et 2] ; flotte et recommandation : source non définie [ne sait pas].

**J8. Quels épics, et lequel d'abord ?**
Réponse : base et collecte d'abord (la base existe, la collecte par API reste à faire) ; puis recherche de stations, estimation d'économie ; la prévision est conditionnelle ; agents et rapport sont reportés [choix simulé].

**J9. Quelles décisions sont différées, et à qui reviennent-elles ?**
Réponse : disponibilité des transactions de cartes (Inès) ; clients pilotes (direction et Léa) ; niveau de disponibilité (Inès) ; protection des données (Inès) ; hébergement (architecte, étape 5) [choix simulé, rôles tirés du brief].
