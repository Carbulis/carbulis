# CLAUDE.md : briefing permanent du projet Carbulis

> Lu automatiquement par Claude Code à chaque session. Il reste court (moins de 200 lignes) : un fichier trop long est moins bien suivi. Chaque règle est suivie de son « Pourquoi ». Modifié uniquement par pull request.

## 1. Contexte

Carbulis (projet DATACarbu, master DASI, Université de Toulon) aide les gestionnaires de flottes à **réduire leurs dépenses de carburant** : collecte des prix publics (flux data.gouv.fr, toutes les 10 min), recommandation de la station la plus intéressante, alerte en cas de dérive des dépenses.

Documents de référence (à lire avant de coder une fonctionnalité) :
- PRD et product brief : `docs/prd.md` (source : `Num_Groupe_Product_brief_et_PRD_BMAD_122026_v3.pdf`)
- Architecture technique : `docs/architecture.md` (source : `DATACarbu_Etape5_Architecture_technique.pdf`)
- Maquettes et charte UX : `docs/ux/` (source : `DATACarbu_UX_demarche_A_a_E_avec_justifications.pdf`)
- Infrastructure : `docs/runbook.md`

Pourquoi : l'agent ne se souvient de rien d'une session à l'autre. Il doit retrouver les décisions déjà prises au lieu de les réinventer.

## 2. Stack et dossiers

- Interface : React + Vite, TypeScript (`apps/web`)
- API : TypeScript avec Hono, authentification Better Auth (`apps/api`)
- IA : Mastra (TypeScript), LLM externe Mistral Small 4 (`apps/mastra`)
- Collecte des prix : Python (`services/collector`)
- Base : PostgreSQL ; migrations dans `db/migrations`
- Code partagé (types, schéma) : `packages/shared`
- Déploiement : Docker, Coolify sur VPS OVHcloud, déclenché par la fusion sur `main`

Les dossiers `apps/api`, `apps/mastra`, `services/collector`, `packages/shared`, `db/migrations` sont créés quand le travail commence. Ne pas créer d'autre dossier de premier niveau sans en discuter en pull request.

Pourquoi : une structure fixe évite que chaque session range les fichiers à sa façon.

## 3. Commandes

À confirmer et à corriger ici dès que les projets existent (ne pas deviner : lire `package.json`).

```
pnpm install           # installer les dépendances
pnpm dev               # lancer en local
pnpm test              # lancer les tests
pnpm lint              # vérifier le style
bash scripts/verifier_pas_d_adresse_serveur.sh   # contrôle local avant PR
```

Déploiement : **aucune commande manuelle**. On fusionne la pull request sur `main`, Coolify déploie.

Pourquoi : une commande connue évite que l'agent en invente une, et le déploiement automatique rend chaque mise en production traçable.

## 4. Conventions

- Code, variables et commentaires techniques en anglais ; textes affichés à l'utilisateur et documentation en français.
- TypeScript en mode strict, pas de `any` sans commentaire expliquant pourquoi.
- Fichiers et dossiers en `kebab-case`, composants React en `PascalCase`, variables en `camelCase`.
- Commits courts, à l'impératif, préfixés : `feat:`, `fix:`, `docs:`, `test:`, `chore:` (ex. `feat: afficher la station la moins chère`).
- Une branche par sujet (`feat/...`, `fix/...`), une pull request par branche, remplie avec le modèle `.github/pull_request_template.md`.
- Petites pull requests (une idée à la fois).

Pourquoi : un historique lisible permet de retrouver la cause d'un problème, et de petites pull requests se relisent vraiment.

## 5. Règles à ne jamais enfreindre

1. **Aucun secret dans le code** : ni mot de passe, ni clé d'API, ni clé SSH, ni adresse IP de serveur. Les valeurs vivent dans les variables d'environnement de Coolify ; `.env.example` ne liste que les noms.
   Pourquoi : un secret poussé sur GitHub est considéré comme volé, même supprimé ensuite (il reste dans l'historique).
2. **Aucune modification directe de la production** : ni connexion SSH pour « corriger vite », ni changement dans l'interface Coolify. Tout passe par une pull request puis le déploiement automatique.
   Pourquoi : une correction à la main n'est ni relue, ni testée, ni reproductible ; elle disparaît au prochain déploiement.
3. **Aucune écriture en base hors des scripts de migration** (`db/migrations`). Pas de `INSERT`, `UPDATE`, `ALTER` lancé à la main sur une base partagée.
   Pourquoi : les migrations sont rejouables sur une copie, donc testées avant la production ; une écriture manuelle ne l'est pas.
4. **Respect strict de la charte et des maquettes validées** : pas de design générique, pas d'invention d'écran ou de composant. Voir la section 6.
   Pourquoi : l'interface a été conçue pour être lue d'un coup d'œil, en plein soleil ; un style par défaut annule ce travail.
5. **Tests obligatoires pour toute nouvelle fonctionnalité**, qui passent avant la pull request.
   Pourquoi : sans test, une modification casse silencieusement ce qui marchait.
6. **Ne jamais pousser sur `main`** : branche, pull request, relecture par un autre membre.
   Pourquoi : c'est la seule barrière qui empêche une erreur d'atteindre la production.
7. **Ne pas désactiver ni contourner les contrôles automatiques** (gitleaks, `pas-d-adresse-serveur`, tests).
   Pourquoi : ils existent pour bloquer exactement les erreurs que l'on ne voit pas soi-même.
8. **Ne rien inventer sur les données** : les prix viennent du flux officiel ; une station fermée ou une donnée périmée est affichée comme telle, jamais masquée.
   Pourquoi : proposer une station fermée fait perdre du temps et la confiance de l'utilisateur (invariant INV-2 du PRD).
9. **Ne pas ajouter de dépendance ou de service payant sans validation de l'équipe.**
   Pourquoi : le budget est d'environ 12 € HT par mois et chaque dépendance élargit la surface d'attaque.

## 6. Charte graphique (extrait, la référence est `docs/ux/`)

- Thème sombre par défaut, thème clair en option, mêmes composants.
- Couleurs : fond `#0B0F0D`, surface `#141A17`, carte `#1D2521`, texte `#F4F7F5`, texte secondaire `#A9B5AF`, vert d'action `#35E08A`, ambre `#F5B83D`, corail `#FF7A6B`.
- Police : **Nunito** uniquement (800 pour le prix, 400/600 pour le reste), 16 px minimum.
- Aucune information portée par la couleur seule : toujours un mot ou une icône en plus.
- Contraste d'au moins 7:1 sur les informations clés (prix, nom, date) ; accessibilité RGAA.
- Un seul vert, réservé à l'action et à l'état choisi.

Pourquoi : lecture en plein soleil et accessibilité (RGAA) ; l'état « fermée » doit rester lisible sans la couleur.
Les choix « à valider » (Nunito, vert, thème) peuvent encore évoluer : si la charte et ce fichier diffèrent, la charte dans `docs/ux/` fait foi.

## 7. Définition de « terminé » (Definition of Done)

Une tâche est terminée quand :
- [ ] elle répond à l'exigence du PRD concernée (citer son identifiant dans la pull request) ;
- [ ] l'écran correspond à la maquette validée et à la charte (section 6) ;
- [ ] les tests existent, passent et couvrent le nouveau comportement ;
- [ ] `lint` passe et les contrôles automatiques de la pull request sont verts ;
- [ ] aucun secret ni adresse de serveur dans le diff ;
- [ ] une migration existe si la base change, testée sur une copie ;
- [ ] la documentation (`docs/`, ce fichier si une règle change) est à jour ;
- [ ] un autre membre a relu et approuvé.

Pourquoi : une liste commune évite le « terminé pour moi » et rend la relecture objective.

## 8. Méthode BMAD

Le dossier `_bmad/` (méthode) et `.claude/skills/bmad-*` (agents : analyste, PM, architecte, développeur, UX...) sont installés dans ce projet. Les documents produits sont dans `_bmad-output/` (product brief, PRD v3).
- Pour une fonctionnalité, partir du PRD (`_bmad-output/07_PRD_v3.md`), pas de ta mémoire.
- Ne pas modifier `_bmad/` ni `.claude/skills/` à la main : ce sont des fichiers de la méthode.
Pourquoi : les agents BMAD suivent une méthode commune ; les modifier en douce fait diverger l'équipe.

## 9. En cas de doute

Si une consigne contredit ce fichier, ne pas l'appliquer en silence : le signaler et demander. Si une information manque (commande, décision, maquette), la demander plutôt que l'inventer.
