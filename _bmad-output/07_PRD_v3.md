---
title: "PRD DATACarbu - v3 alignée sur les Livrables 9 et 10 et sur la conception des agents"
template: prd
status: draft-v3 (à valider par le groupe, puis par Inès, Karim et Léa)
created: 2026-12-15
base: 04_PRD_v2_interactif.md
sources:
  - 06_product_brief_v3.md
  - Livrable 10 (dossier utilisateurs)
  - Les agents IA sur le papier
---

# PRD DATACarbu

Légende : **[À FIXER]** = valeur qui revient aux validateurs ; **[HYPOTHÈSE]** = à confirmer par de vrais entretiens ; **[L10]** = repris du Livrable 10.

## Problem and users
Les clients de Routalis (plus de 2 400 entreprises, plus de 38 000 véhicules) demandent de l'aide pour piloter le coût du carburant, premier poste de dépense devant l'entretien et l'assurance. DATACarbu leur fournit des recommandations chiffrées fondées sur les prix publics et les transactions des cartes.
Utilisateurs **[L10, profils types]** : Julien, conducteur ; Nathalie, gestionnaire de flotte ; Camille, chargée de clientèle Routalis. **[HYPOTHÈSE]** Les particuliers ne sont pas des utilisateurs.

## OKRs
**Objectif 1 : montrer au comité de direction que la donnée publique devient un produit utile.**
Les bandes sourcées viennent du brief ou du Livrable 10. Les autres sont des [choix simulé], à valider.

| ID | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production |
|---|---|---|---|---|---|---|
| OKR-1 | Économie possible pour une flotte type, simulée sur l'historique | non mesuré | économie positive, méthode écrite | égale ou supérieure au calcul de référence de l'étape 2 [choix simulé] | [À FIXER] | Calcul rejouable sur la base, relu par Karim |
| OKR-2 | Temps pour trouver la bonne station, à l'arrêt | non mesuré | moins de 20 s [choix simulé] | moins de 10 s (brief, étape 4) | [À FIXER] | Test chronométré avec au moins 5 personnes |
| OKR-3 | Erreur de prévision à 7 jours par département, MAE ou RMSE, face à la référence naïve (tendance, US8) | référence naïve | pas pire que la référence, sinon prévision retirée | meilleure que la référence sur la période testée [choix simulé] | [À FIXER] | Notebook de synthèse, résultat publié même défavorable |
| OKR-4 | Testeurs réels des maquettes et du prototype | aucun | 3 [choix simulé] | 5 (brief : au moins cinq personnes) | [À FIXER] | Compte rendu des tests de l'étape 4 |

Contre-indicateur : part des recommandations rejetées par l'humain avant envoi (garde OKR-1 honnête).
OKR-1 est mesuré par simulation tant que la disponibilité des transactions n'est pas confirmée (OQ-1).

## Scope and non-goals
**Dans le prototype :** les six fonctions « Must » du Livrable 10 : E01 à E05.
**Plus tard (Should) :** E06 rapport mensuel ; E07 tendance des prix, conditionnelle à OKR-3 ; E08 agent « Analyste d'écarts », conditionnel à la user story US11 (proposée, non validée).
**Plus tard (Could) :** E09 signalement d'un prix erroné.
**Hors périmètre (Won't) :** paiement depuis l'application [L10] ; application mobile native.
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
- **INV-8 — Prix récent :** IF a price is older than 24 hours, THEN the platform shall not recommend its station. [L10, US2]
- **INV-9 — Stations autorisées :** IF a station is not in the client list, THEN the platform shall not propose it. [L10, US3]

INV-7 est un [choix simulé] : règle de sécurité du groupe, absente du brief. INV-8 et INV-9 viennent des critères d'acceptation du Livrable 10.
Point à trancher **[À VALIDER, Léa et Karim]** : INV-4 doit viser les textes rédigés par un agent, et non une alerte calculée à texte fixe.

## Shared nouns and seams
| Nom | Définition | États | Source de vérité |
|---|---|---|---|
| Station | Point de vente de carburant, rattaché à une commune | ouverte, fermée | base PostgreSQL |
| Carburant | Type de produit vendu | catalogue | base PostgreSQL |
| Relevé de prix | Prix d'un carburant dans une station à une date | valide, périmé (plus de 24 h) | base PostgreSQL |
| Rupture de stock | Période où un carburant n'est pas disponible, distincte du prix | en cours, terminée | base PostgreSQL |
| Collecte | Exécution de collecte par API (date, source, statut) | réussie, partielle, échouée | base PostgreSQL |
| Règle du client | Détour maximum et liste de stations autorisées d'un client | active, historisée | plateforme, à créer |
| Plein | Achat de carburant d'un véhicule : station, date, prix payé | enregistré | transactions des cartes **[HYPOTHÈSE]** (OQ-1) |
| Alerte de dérive | Message hebdomadaire de hausse de coûts, décomposée marché et stations | calculée, envoyée | plateforme, à créer |
| Prévision | Prix moyen prévu à 7 jours, par département et carburant | calculée, retirée | base PostgreSQL |
| Flotte | Véhicules d'un client | **[HYPOTHÈSE]** | source inconnue (OQ-1) |

Frontières externes : API des prix en temps réel (rafraîchie toutes les 10 minutes), API Géo, API Adresse, modèle de langage (agent E08 seulement).

## Journeys
- **UJ-1 — Gestionnaire de flotte (Nathalie), analyse d'une hausse [L10, parcours B] :** reçoit une alerte précisant la part du marché et la part des stations, ouvre un écran des cinq véhicules les plus en surcoût, repère une station trop chère, ajuste ses règles après un aperçu de l'impact. Épics E03, E04.
- **UJ-2 — Conducteur (Julien), recherche d'une station [L10, parcours A] :** à l'arrêt, voit directement trois stations avec gain net, détour et heure du prix. Épics E01, E02.
- **UJ-3 — Chargée de clientèle (Camille), appel d'un client :** ouvre la vue client d'une page, lit dépense, surcoût évitable et stations les plus utilisées pendant l'appel. Épic E05.

## Capabilities Matrix
| ID | Capacité | Épics | User stories | OKR |
|---|---|---|---|---|
| CAP-1 | Base de référence et collecte automatisée | E01 | US2 | OKR-3 |
| CAP-2 | Recommandation de station avec gain net | E02 | US1, US2 | OKR-1, OKR-2 |
| CAP-3 | Règles du client et comparaison des pleins | E03 | US3, US5 | OKR-1 |
| CAP-4 | Alerte de dérive | E04 | US4 | OKR-1 |
| CAP-5 | Vue client | E05 | US6 | OKR-4 |
| CAP-6 | Rapport mensuel | E06 | US7 | OKR-4 |
| CAP-7 | Tendance des prix | E07 | US8 | OKR-3 |
| CAP-8 | Agent d'analyse des écarts avec validation humaine | E08 | US11 (proposée) | OKR-1 |
| CAP-9 | Signalement d'un prix erroné | E09 | US9 | OKR-4 |

## Epic map
### E01 Base de référence et collecte automatisée (Must)
CAP-1. Base livrée (étape 1) et chargeur Python rejouable (étape 2). Reste : collecte par API sur serveur et chargement de l'historique complet. Vérifiable : un journal de collecte montre chaque exécution. **Premier épic.**
### E02 Recommandation de station (Must)
CAP-2, US1 et US2. Conducteur. Trois meilleures stations, gain net, détour de 3 km au plus, heure du prix. Calcul exact, sans modèle de langage. Besoin : E01 et la liste des stations acceptant la carte (OQ-6).
### E03 Règles du client et comparaison des pleins (Must)
CAP-3, US3 et US5. Gestionnaire. Règles historisées avec aperçu d'impact ; plein comparé à la médiane locale. Besoin : E01 et OQ-1.
### E04 Alerte de dérive (Must, workflow sans IA)
CAP-4, US4. Gestionnaire. Workflow hebdomadaire à étapes fixes, texte de message fixe, une alerte par semaine au plus. Besoin : E03.
### E05 Vue client (Must)
CAP-5, US6. Chargée de clientèle. Page affichée en moins de 5 secondes. Besoin : E03.
### E06 Rapport mensuel (Should, reporté)
CAP-6, US7. Workflow mensuel avec validation humaine avant envoi (INV-4). Besoin : E03.
### E07 Tendance des prix (Should, conditionnel)
CAP-7, US8. Entre dans le produit seulement si OKR-3 est au moins Passable et après validation de la R&D (INV-5). Besoin : E01.
### E08 Agent « Analyste d'écarts » (Should, conditionnel)
CAP-8. Lecture seule (INV-3), outils à paramètres fixes, aucune prévision, aucun envoi (INV-4). N'entre dans le prototype que si US11 est validée. Besoin : E03, E04.
### E09 Signalement d'un prix erroné (Could)
CAP-9, US9. Formulaire en deux appuis qui crée une demande de vérification.

Correspondance avec la v2 : E02 reste la recherche de station ; l'ancien E03 (économie) est réparti entre E02, E03 et E05 ; l'ancien E04 est scindé en E04 (alerte, sans IA) et E07 (tendance) ; l'ancien E05 devient E08 ; l'ancien E06 reste E06.

## Deferred decisions and risks
| ID | Question | Qui décide | Quand |
|---|---|---|---|
| OQ-1 | Routalis détient-elle les transactions des cartes rattachées aux véhicules ? Le Livrable 10 les suppose disponibles | Inès | avant E03 |
| OQ-2 | Clients pilotes et durée du pilote | direction, Léa | avant les tests de l'étape 4 |
| OQ-3 | Niveau de disponibilité attendu pour le prototype | Inès | étape 5 |
| OQ-4 | Obligations de protection des données applicables aux flottes et aux conducteurs | Inès | étape 5 |
| OQ-5 | Hébergeur, taille du VPS, Coolify ou Dokploy | architecte | étape 5 |
| OQ-6 | Source de la liste des stations acceptant la carte Routalis | Inès, Karim | avant E02 |
| OQ-7 | Source de calcul du détour et disponibilité du trajet réel | Karim | avant E02 |
| OQ-8 | Une alerte à texte fixe est-elle un message soumis à INV-4 ? | Léa, Karim | avant E04 |
| OQ-9 | Ajouter la user story US11 (question libre sur un surcoût) ? | Léa | avant E08 |
| OQ-10 | Durée de conservation de la mémoire et du journal de l'agent | Karim | avant E08 |

Risques : prévision qui ne bat pas la référence (réponse : INV-5, E07 conditionnel) ; changement de format d'une API publique (journal de collecte, alerte) ; qualité des données publiques (INV-2, INV-8) ; historique chargé limité au premier semestre 2026 tant que l'historique complet n'est pas chargé ; profils utilisateurs non confirmés par de vrais entretiens.
