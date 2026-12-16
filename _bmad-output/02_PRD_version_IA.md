---
title: "PRD DATACarbu - version produite par l'agent chef de produit (John), non relue"
template: prd
status: draft-IA-brut
created: 2026-12-15
sources:
  - 01_product_brief_version_IA.md
  - brief du projet DATACarbu
note: "Texte tel que proposé par l'IA. Aucune correction humaine. Les corrections sont dans 02b et dans le journal."
---

# PRD DATACarbu

## Problem and users
Les gestionnaires de flotte clients de Routalis subissent les variations de prix à la pompe sans outil pour décider où et quand faire le plein. DATACarbu leur fournit des recommandations chiffrées fondées sur les prix publics. Utilisateurs : gestionnaire de flotte, conducteur, chargé de clientèle Routalis. Non-utilisateurs : particuliers.

## OKRs
**Objectif 1 : prouver que la donnée publique devient un produit utile.** *(propositions de John)*

| ID | Mesure | Aujourd'hui | Passable | Bon | Excellent | Mesure en production |
|---|---|---|---|---|---|---|
| OKR-1 | Économie moyenne sur la dépense carburant des clients pilotes | inconnu | 1 % | 3 % | 6 % | Comparaison dépenses avant/après |
| OKR-2 | Temps pour trouver une station | inconnu | 20 s | 10 s | 5 s | Test utilisateur chronométré |
| OKR-3 | Erreur de prévision à 7 jours (MAE) par rapport à la référence naïve | référence | égale | -10 % | -25 % | Rapport hebdomadaire |
| OKR-4 | Clients pilotes actifs chaque semaine | 0 | 50 % | 80 % | 95 % | Journal d'usage |

Contre-indicateurs : taux de recommandations rejetées par l'humain (garde OKR-1 honnête).

## Scope and non-goals
Dans la version 1 : recherche de stations, économie estimée, alerte de hausse, rapport mensuel, accès conducteur, tableau de bord gestionnaire.
Plus tard : transactions des cartes carburant, mobile natif.
Jamais : vente de données personnelles, conseil financier.

## Invariants
- **INV-1 — Date visible :** The platform shall display the collection date of every price shown.
- **INV-2 — Lecture seule :** The analysis and AI agents shall use a read-only database account.
- **INV-3 — Validation humaine :** IF an agent drafts a message for a client, THEN the platform shall hold it until a human approves it.
- **INV-4 — Prévision honnête :** IF the forecast model does not beat the naive baseline, THEN the platform shall not present forecasts as reliable.
- **INV-5 — Accessibilité :** The interface shall meet RGAA requirements.
- **INV-6 — Disponibilité :** The platform shall be available 99,9 % of the time.

## Shared nouns and seams
| Nom | Définition | États | Source de vérité |
|---|---|---|---|
| Station | Point de vente de carburant | ouverte, fermée | base PostgreSQL |
| Carburant | Type de produit vendu | actif | base PostgreSQL |
| Relevé de prix | Prix d'un carburant dans une station à une date | valide, en rupture, aberrant | base PostgreSQL |
| Flotte | Ensemble de véhicules d'un client | active | base Routalis |
| Prévision | Prix moyen prévu à 7 jours par département | calculée, périmée | base PostgreSQL |
| Recommandation | Conseil produit pour une flotte | brouillon, validée, envoyée | plateforme |

Interfaces externes : API des prix en temps réel (data.economie.gouv.fr), API Géo, API Adresse, fournisseur du modèle de langage.

## Journeys
- **UJ-1 — Gestionnaire :** il ouvre le tableau de bord, voit l'économie estimée et l'alerte, exporte le rapport.
- **UJ-2 — Conducteur :** il ouvre le lien à l'arrêt, choisit son carburant, voit la station recommandée en dix secondes.

## Capabilities Matrix
| ID | Capacité | Épics | OKR |
|---|---|---|---|
| CAP-1 | Base et collecte des prix | E01 | OKR-3 |
| CAP-2 | Recherche et classement de stations | E02 | OKR-2 |
| CAP-3 | Estimation d'économie | E03 | OKR-1 |
| CAP-4 | Prévision et alertes | E04 | OKR-3 |
| CAP-5 | Agents IA avec validation humaine | E05 | OKR-1 |
| CAP-6 | Rapport mensuel | E06 | OKR-1, OKR-4 |

## Epic map
### E01 Base et collecte automatique
CAP-1. Fournit des prix à jour et un historique complet. Vérifiable : la collecte tourne seule et un journal montre chaque exécution. Premier épic à réaliser.
### E02 Recherche de stations
CAP-2. Pour le conducteur et le gestionnaire. Vérifiable : une station est trouvée en moins de 10 secondes. Dépend de E01.
### E03 Estimation d'économie
CAP-3. Pour le gestionnaire. Vérifiable : le calcul est expliqué et reproductible. Dépend de E01.
### E04 Prévisions et alertes
CAP-4. Vérifiable : MAE comparée à la référence naïve. Dépend de E01.
### E05 Agents IA
CAP-5. Vérifiable : aucun message client sans validation. Dépend de E02, E03.
### E06 Rapport mensuel
CAP-6. Vérifiable : un rapport est généré pour une flotte. Dépend de E03.

## Deferred decisions and risks
| ID | Question | Qui décide | Quand |
|---|---|---|---|
| OQ-1 | Transactions des cartes disponibles ? | Inès | avant E03 |
| OQ-2 | Hébergeur et taille du VPS | architecte | étape 5 |

Risques : prévision trop imprécise ; changement de format des API ; données de stations erronées.
