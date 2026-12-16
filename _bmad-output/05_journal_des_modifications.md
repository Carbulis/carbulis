---
title: "Journal des modifications - brief et PRD DATACarbu"
created: 2026-12-15
---

# Journal des modifications

Ce journal compare la production brute des agents BMAD (Mary pour le brief, John pour le PRD) et la version relue. Les corrections ci-dessous sont des **propositions de relecture** faites avec les sources du projet ; elles doivent être relues et tranchées par Manelle et le groupe. Colonne « Qui décide » : ce qui reste à valider par une personne.

## Conditions de la séance

- Installation : BMAD Method v7.2.1 (modules Core Tools, Method, Toolsmith), agent Claude Code, installée par `npx bmad-method install`, puis configurée avec les valeurs par défaut (aucun design system, dépôt unique).
- Brainstorming : mode « idées par l'IA » (l'agent génère seul), 58 entrées dans `ideas.md`, quatre techniques (Job to Be Done, inversion des hypothèses, une seule fonction, analyse d'échec). La méthode recommande plus de 100 idées ; nous en sommes loin, à cause du mode non interactif.
- Limite majeure : les agents ont travaillé sans entretien avec des utilisateurs ni échange avec Inès, Karim ou Léa. Les deux documents sont donc des hypothèses structurées, pas une analyse de besoin.
- Le mode interactif de BMAD pose des questions avant de proposer (par exemple sur les OKR). Il n'a pas été utilisé : la séance a été faite sans interlocuteur. C'est un écart par rapport à l'usage prévu.

## Brief : proposé par l'IA, modifié, pourquoi

| # | Proposition de l'IA | Modification | Pourquoi | Qui décide |
|---|---|---|---|---|
| B1 | « Une économie moyenne de 3 % » comme critère de succès | Chiffre supprimé ; critère laissé à fixer | Aucune source ne donne 3 % ; le gabarit BMAD interdit d'inventer une métrique | Inès, Léa, Karim |
| B2 | « 80 % des clients pilotes utilisent la plateforme chaque semaine » | Supprimé | Chiffre inventé ; aucun client pilote n'est désigné | Direction |
| B3 | « Trouver sa recommandation en moins de 30 secondes » | Remplacé par « moins de dix secondes » pour la station | Le brief de Léa fixe dix secondes ; 30 s était inventé | - |
| B4 | « Aujourd'hui un gestionnaire fait le plein au hasard ou par habitude » | Passé en hypothèse à confirmer en entretien | Affirmation non observée | Groupe, après entretiens |
| B5 | « Les applications grand public listent les prix » et avantage « historique complet depuis 2026 » | Avantage passé en hypothèse ; comparaison de deux offres existantes demandée | Aucun concurrent n'a été étudié. De plus, la base contient le premier semestre 2026, pas l'historique complet | Groupe |
| B6 | Solution à six fonctions (détour, rapport mensuel, etc.) | Réduit à trois candidats ; détour et rapport reportés | Le brief limite le prototype aux « Must have » ; détour et rapport exigent des trajets et des dépenses non confirmés | Groupe, après entretiens |
| B7 | La direction et la CTO classées parmi les utilisateurs | Séparés en « décideurs et validateurs » | Ils jugent le produit sans l'utiliser | - |
| B8 | Aucune contrainte technique | Ajout de PostgreSQL, Mastra, Coolify ou Dokploy, GitHub, RGAA | Contraintes déjà arrêtées dans le brief du projet | - |
| B9 | Pas de questions ouvertes | Section ajoutée (transactions, pilotes, couverture, protection des données) | Ce sont les angles morts les plus lourds de conséquences | Inès |
| B10 | Hors v1 : application mobile native, paiement, hors France | Conservé | Aucune raison de le changer ; non justifié non plus : à vérifier | Groupe |

## PRD : proposé par l'IA, modifié, pourquoi

| # | Proposition de l'IA | Modification | Pourquoi | Qui décide |
|---|---|---|---|---|
| P1 | OKR-1 : 1 % / 3 % / 6 % d'économie | Bandes laissées à fixer ; mesure par simulation sur flotte type | Valeurs sans source ; la mesure « avant/après » exige les transactions des cartes, dont la disponibilité n'est pas confirmée. La simulation correspond à l'analyse prescriptive demandée par Karim | Inès, Karim |
| P2 | OKR-2 : 20 s / 10 s / 5 s | Bon = moins de 10 s (source : brief), autres bandes à fixer | Seul le seuil de dix secondes est sourcé | Léa |
| P3 | OKR-3 : -10 % et -25 % d'erreur | Passable = pas pire que la référence, sinon prévision retirée ; autres bandes à fixer | La règle « s'il ne fait pas mieux, dis-le » vient de Karim ; les pourcentages étaient inventés | Karim |
| P4 | OKR-4 : 50 / 80 / 95 % de clients actifs | Bandes laissées à fixer | Aucun pilote n'est défini | Direction |
| P5 | INV-6 : disponibilité de 99,9 % | Supprimé, devient OQ-3 | Chiffre sans source, coûteux à tenir pour un prototype | Inès |
| P6 | INV-2 : « les agents utilisent un compte en lecture seule » | Conservé (INV-3), et ajout d'un invariant sur les stations fermées et les ruptures | Le compte en lecture seule vient de l'étape 1. Les ruptures et fermetures sont des cas réels des données | - |
| P7 | INV-5 : « la plateforme ne présente pas les prévisions comme fiables » | Reformulé : pas d'alerte si OKR-3 n'est pas au moins Passable | Rendre l'invariant vérifiable (réussite ou échec) et le relier à la mesure | - |
| P8 | Noms partagés : « Relevé de prix » avec un état « en rupture » ; « Flotte » et « Recommandation » présentées comme existantes | Rupture de stock séparée du prix ; ajout de « Collecte » ; Flotte marquée comme source inconnue | Dans nos données, les ruptures sont distinctes des prix (étape 1). Flotte n'existe pas dans la base | Inès |
| P9 | Parcours avec « il exporte le rapport » | Export retiré du parcours ; personas laissés à nommer | Le rapport est reporté ; les personas viennent des entretiens de l'étape 4 | - |
| P10 | Six épics, tous dans la version 1 | E01 à E03 pour le prototype, E04 conditionnel, E05 et E06 reportés | Règle du brief : un agent sans cas d'usage identifié n'entre pas dans le prototype | Groupe, Léa |
| P11 | E01 présenté comme à construire | Précisé : base livrée (étape 1), chargeur Python (étape 2) ; reste la collecte par API et l'historique complet | Cohérence avec le travail déjà fait | - |
| P12 | « Jamais : vente de données personnelles, conseil financier » | Supprimé | Aucune décision de la direction ne le dit | Direction |
| P13 | Risques génériques | Ajout de la limite « historique chargé = premier semestre 2026 » | Risque réel pour les analyses | - |

## Ce que l'IA a bien fait (conservé tel quel)

- La structure du PRD (problème, OKR, invariants, noms, parcours, matrice des capacités, épics, décisions différées) et les identifiants stables.
- Les invariants en syntaxe EARS (date visible, lecture seule, validation humaine, accessibilité).
- Le découpage en capacités et en épics, dont l'ordre : base et collecte d'abord.
- L'idée d'imposer l'honnêteté de la prévision face à la référence naïve.

## Vérifications

- `spec_lint.py` de BMAD sur les deux versions du PRD : 0 remarque. Le contrôle est formel (structure et identifiants) : il ne vérifie pas le fond.
- Chaque chiffre retiré (3 %, 80 %, 99,9 %, -10 %, -25 %...) a été cherché dans le brief du projet : aucun n'y figure.

## Points que Manelle et le groupe doivent trancher avant l'étape 4

1. Les bandes des quatre OKR (qui les fixe : Inès, Léa, Karim).
2. Les trois fonctions candidates du prototype, après les entretiens.
3. Les questions ouvertes OQ-1 à OQ-5.
4. Si ce travail doit être refait en mode interactif, avec vos réponses aux questions de Mary et de John : c'est l'usage prévu de BMAD et il donnerait un meilleur résultat.

## Deuxième passage : séance interactive avec réponses simulées

Manelle a demandé que Claude réponde à sa place aux questions de Mary et John. Fichiers : `03_seance_interactive_questions_reponses.md`, `03_product_brief_v2_interactif.md`, `04_PRD_v2_interactif.md` (le PRD v2 passe le contrôle de structure sans remarque).

| # | Version précédente | Version v2 | Pourquoi | Qui décide |
|---|---|---|---|---|
| V1 | Bandes d'OKR toutes « à fixer » | Bandes sourcées du brief (10 s, 5 testeurs, prévision face à la référence) ; autres bandes en « choix simulé » | La séance interactive demande des valeurs ; les relier à un calcul de l'étape 2 évite d'inventer un pourcentage | Inès, Léa, Karim |
| V2 | OKR-4 sur l'usage des clients pilotes | OKR-4 sur le nombre de testeurs (3 puis 5) | Aucun client pilote n'existe ; le brief exige au moins cinq testeurs | Groupe |
| V3 | Critères de succès sans seuil d'économie | Économie positive en simulation, montant lu dans le calcul de l'étape 2 | Aucune source pour un pourcentage | Karim |
| V4 | 6 invariants | INV-7 « aucun secret dans le code » ajouté | Règle de sécurité du groupe, absente du brief | Groupe |

**Limite principale.** Ces réponses ont été écrites par la même IA qui avait produit les premières versions. Elles ne remplacent ni les entretiens de l'étape 4 ni les validations d'Inès, Karim et Léa : la valeur d'une séance interactive vient d'un interlocuteur qui sait ce que l'IA ignore. Chaque ligne « choix simulé » doit être confirmée ou changée par une personne.
