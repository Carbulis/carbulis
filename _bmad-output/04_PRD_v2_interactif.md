---
title: "PRD DATACarbu - v2 après séance interactive (réponses simulées)"
template: prd
status: draft-v2 (réponses simulées par Claude, à valider par Manelle et le groupe, puis par Inès, Karim et Léa)
created: 2026-12-15
base: 02b_PRD_corrige.md
séance: 03_seance_interactive_questions_reponses.md
sources:
  - 01b_product_brief_corrige.md
  - brief du projet DATACarbu
journal: 05_journal_des_modifications.md
---

# PRD DATACarbu

Légende : **[À FIXER]** = valeur qui revient aux validateurs ; **[HYPOTHÈSE]** = à confirmer par les entretiens de l'étape 4.

## Problem and users
Les clients de Routalis (plus de 2 400 entreprises, plus de 38 000 véhicules) demandent de l'aide pour piloter le coût du carburant, premier poste de dépense devant l'entretien et l'assurance. DATACarbu leur fournit des recommandations chiffrées fondées sur les prix publics, avec un historique complet des prix.
Utilisateurs : gestionnaire de flotte, conducteur professionnel, chargé de clientèle Routalis. **[HYPOTHÈSE]** Les particuliers ne sont pas des utilisateurs : les clients de Routalis sont des entreprises et des collectivités.

## OKRs
**Objectif 1 : montrer au comité de direction que la donnée publique devient un produit utile.**
Les bandes sourcées viennent du brief. Les autres sont des [choix simulé] pris à la place de Manelle, à valider. Les valeurs sans base restent à fixer.

| ID | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production |
|---|---|---|---|---|---|---|
| OKR-1 | Économie possible pour une flotte type, simulée sur l'historique | non mesuré | économie positive, méthode écrite | égale ou supérieure au calcul de référence de l'étape 2 [choix simulé] | [À FIXER] | Calcul rejouable sur la base, relu par Karim |
| OKR-2 | Temps pour trouver la bonne station, à l'arrêt | non mesuré | moins de 20 s [choix simulé] | moins de 10 s (brief, étape 4) | [À FIXER] | Test chronométré avec au moins 5 personnes |
| OKR-3 | Erreur de prévision à 7 jours par département, MAE ou RMSE, face à la référence naïve | référence naïve | pas pire que la référence, sinon prévision retirée | meilleure que la référence sur la période testée [choix simulé] | [À FIXER] | Notebook de synthèse, résultat publié même défavorable |
| OKR-4 | Testeurs réels des maquettes et du prototype | aucun | 3 [choix simulé] | 5 (brief : au moins cinq personnes) | [À FIXER] | Compte rendu des tests de l'étape 4 |

Contre-indicateur : part des recommandations rejetées par l'humain avant envoi (garde OKR-1 honnête).
OKR-1 est mesuré par simulation, parce que la mesure « avant/après » exige les transactions des cartes, dont la disponibilité n'est pas confirmée (OQ-1).

## Scope and non-goals
**Dans le prototype :** uniquement les « Must have » des user stories de l'étape 4, parmi E01 à E03 et, sous condition, E04.
**Plus tard :** E05 (agents) pour chaque agent qui sert un cas d'usage identifié ; E06 (rapport mensuel) ; transactions des cartes ; application mobile native.
**Jamais :** aucun non-objectif n'est posé sans décision de la direction **[À FIXER]**.
**Contraintes de Routalis :** PostgreSQL, Mastra, Coolify ou Dokploy sur VPS géré, GitHub.

## Invariants
- **INV-1 — Date visible :** The platform shall display the collection date of every price it shows.
- **INV-2 — Données invalides exclues :** IF a station is closed or a fuel is out of stock, THEN the platform shall not present its price as available.
- **INV-3 — Lecture seule :** The analysis and AI agents shall use a read-only database account.
- **INV-4 — Validation humaine :** IF an agent drafts a message for a client, THEN the platform shall hold it until a human approves it.
- **INV-5 — Prévision honnête :** IF the forecast does not beat the naive baseline (OKR-3, Passable), THEN the platform shall not show the forecast as an alert.
- **INV-6 — Accessibilité :** The interface shall meet the RGAA.
- **INV-7 — Aucun secret :** The repository shall not contain passwords or tokens.

INV-7 est un [choix simulé] : règle de sécurité du groupe, absente du brief.
Retiré par rapport à la version IA : « disponibilité de 99,9 % », qui n'a aucune source (voir OQ-3).

## Shared nouns and seams
| Nom | Définition | États | Source de vérité |
|---|---|---|---|
| Station | Point de vente de carburant, rattaché à une commune | ouverte, fermée | base PostgreSQL |
| Carburant | Type de produit vendu | catalogue | base PostgreSQL |
| Relevé de prix | Prix d'un carburant dans une station à une date | valide | base PostgreSQL |
| Rupture de stock | Période où un carburant n'est pas disponible, distincte du prix | en cours, terminée | base PostgreSQL |
| Collecte | Exécution de collecte par API (date, source, statut) | réussie, partielle, échouée | base PostgreSQL |
| Prévision | Prix moyen prévu à 7 jours, par département et carburant | calculée | base PostgreSQL |
| Flotte | Véhicules d'un client | **[HYPOTHÈSE]** | non définie : source inconnue (OQ-1) |
| Recommandation | Conseil généré pour une flotte | brouillon, validée | plateforme, à créer |

Frontières externes : API des prix en temps réel (rafraîchie toutes les 10 minutes), API Géo, API Adresse, modèle de langage.

## Journeys
- **UJ-1 — Gestionnaire de flotte :** persona à nommer à l'étape 4. Il ouvre la plateforme, choisit un territoire et un carburant, lit l'économie estimée et sa méthode. Épics E01, E03.
- **UJ-2 — Conducteur professionnel :** persona à nommer à l'étape 4. À l'arrêt, il choisit son carburant, voit la station recommandée avec la date du relevé. Épics E01, E02.
Les parcours détaillés et leurs points de friction sont produits à l'étape 4.

## Capabilities Matrix
| ID | Capacité | Épics | OKR |
|---|---|---|---|
| CAP-1 | Base de référence et collecte automatisée | E01 | OKR-3 |
| CAP-2 | Recherche de stations | E02 | OKR-2 |
| CAP-3 | Estimation d'économie | E03 | OKR-1 |
| CAP-4 | Prévision et alerte | E04 | OKR-3 |
| CAP-5 | Agents IA avec validation humaine | E05 | OKR-1 |
| CAP-6 | Rapport mensuel | E06 | OKR-1, OKR-4 |

## Epic map
### E01 Base de référence et collecte automatisée
CAP-1. Base livrée (étape 1) et chargeur Python rejouable (étape 2). Reste : collecte par API sur serveur et chargement de l'historique complet. Vérifiable : un journal de collecte montre chaque exécution. **Premier épic.**
### E02 Recherche de stations
CAP-2. Conducteur et gestionnaire. Vérifiable : test chronométré (OKR-2). Besoin : E01.
### E03 Estimation d'économie
CAP-3. Gestionnaire. Vérifiable : méthode écrite et résultat reproductible sur une flotte type. Besoin : E01. Dépend de la réponse à OQ-1 pour les données réelles de flotte.
### E04 Prévision et alerte (conditionnel)
CAP-4. Entre dans le prototype seulement si OKR-3 est au moins Passable. Besoin : E01.
### E05 Agents IA (reporté)
CAP-5. Chaque agent doit citer un cas d'usage de l'étape 4. Besoin : E02, E03.
### E06 Rapport mensuel (reporté)
CAP-6. Besoin : E03 et une source de dépense de flotte (OQ-1).

## Deferred decisions and risks
| ID | Question | Qui décide | Quand |
|---|---|---|---|
| OQ-1 | Routalis détient-elle les transactions des cartes et la composition des flottes ? | Inès | avant E03 |
| OQ-2 | Clients pilotes et durée du pilote | direction, Léa | avant les tests de l'étape 4 |
| OQ-3 | Niveau de disponibilité attendu pour le prototype | Inès | étape 5 |
| OQ-4 | Obligations de protection des données applicables aux flottes | Inès | étape 5 |
| OQ-5 | Hébergeur, taille du VPS, Coolify ou Dokploy | architecte | étape 5 |

Risques : prévision qui ne bat pas la référence (réponse : INV-5, E04 conditionnel) ; changement de format d'une API publique (journal de collecte, alerte) ; qualité des données publiques (INV-2) ; historique chargé limité au premier semestre 2026 tant que l'historique complet n'est pas chargé.
