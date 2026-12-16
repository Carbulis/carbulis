# Runbook : monter l'infrastructure DATACarbu

**Étape 6 · Projet DATACarbu · Manelle MAYI · version simple du 15 décembre 2026**

> **Important.** Ce guide est écrit **avant** d'avoir tout fait : rien n'a encore été exécuté sur un vrai serveur (je ne peux ni commander ni créer de comptes à ta place). Coche chaque case **seulement après avoir vérifié**, et note la date dans le journal. Les petits scripts sont dans le dossier `scripts/` ; tu copies-colles, tu n'as rien à programmer.

## Ce que tu vas obtenir

Une page « en construction » visible sur `https://carbulis.duckdns.org`, hébergée sur un serveur à toi, avec une base de données sauvegardée chaque nuit.

**Deux changements par rapport à la consigne, à dire à Inès :**
1. **Pas d'achat de domaine** : on prend un nom gratuit chez DuckDNS (`carbulis.duckdns.org`). Pas de verrouillage de domaine possible (le domaine ne t'appartient pas). Suffisant pour un prototype, à remplacer par un vrai domaine plus tard.
2. **Un seul dépôt GitHub** (« monorepo ») comme décidé dans le document d'architecture.

**Règle d'or :** les mots de passe, clés et codes de récupération vont dans un **gestionnaire de mots de passe** (Bitwarden gratuit, par exemple). Jamais dans GitHub, jamais dans ce document.

## Plan (dans cet ordre)

**Ordre choisi : d'abord le site sur Coolify avec GitHub, le nom de domaine ensuite.** Au début, le site s'ouvre avec une adresse automatique de Coolify (voir 4bis) ; le nom `carbulis.duckdns.org` et le HTTPS viennent après (étape 6).

| N° | Étape | Temps estimé |
|---|---|---|
| 2 | Commander et sécuriser le serveur | 45 min |
| 3 | Installer Coolify (l'outil de déploiement) | 20 min |
| 5 | GitHub : organisation, dépôt, protections, lien avec Coolify | 45 min |
| 4bis | Mettre la page en construction en ligne **sans domaine** | 15 min |
| 6 | Base de données + sauvegarde + test de restauration | 60 min |
| 1 + 4 | Nom de domaine gratuit, DNS, HTTPS, fermeture des accès directs | 40 min |
| 7 | Validation finale | 10 min |

(Les numéros sont ceux des sections ci-dessous.) Dans ce document, `<IP>` est l'adresse du serveur (à noter dans ton journal, pas dans GitHub).

---

## 1. Nom de domaine gratuit (à faire après le site sur Coolify)

1. Active la **double authentification** sur ton compte GitHub (Settings → Password and authentication). DuckDNS n'a pas de mot de passe : on s'y connecte avec GitHub ou Google, donc c'est ce compte qui protège ton nom.
2. Va sur `duckdns.org`, connecte-toi, écris `carbulis` dans « domains » puis **add domain**.
3. Copie le **token** (un secret) dans ton gestionnaire de mots de passe.

☐ **Vérifié quand** : `carbulis.duckdns.org` apparaît dans ta liste.

## 2. Le serveur (VPS)

**Pourquoi ce choix :** OVHcloud, en France, 7,21 € HT par mois pour 4 vCores et 8 Go (tarif public de décembre 2026, non contractuel, voir le document d'architecture).

1. Crée ton compte OVHcloud et active sa **double authentification**.
2. Sur ton ordinateur, dans le dossier `scripts/`, lance `bash 01_generer_cle_ssh.sh`. Il crée ta clé SSH (comme un badge numérique) et affiche la partie **publique**. Choisis une passphrase.
3. Commande le **VPS-2**, région **France**, système **Ubuntu 24.04 LTS**, et colle ta **clé publique** dans le champ prévu. Regarde bien le prix affiché avant de payer. Note l'`<IP>`.
4. **Sécuriser tout de suite** (un serveur neuf est attaqué en quelques heures) :

```bash
scp -i ~/.ssh/carbulis_ed25519 scripts/02_durcir_serveur.sh ubuntu@<IP>:/tmp/
ssh -i ~/.ssh/carbulis_ed25519 ubuntu@<IP>
sudo bash /tmp/02_durcir_serveur.sh
```

(L'utilisateur de départ peut s'appeler `ubuntu` ou autre : regarde l'e-mail d'OVHcloud.) Le script fait cinq choses : crée l'utilisateur `deploy` (pas root), interdit les mots de passe SSH (clé obligatoire), ouvre seulement les ports 22, 80 et 443, installe les mises à jour de sécurité automatiques et fail2ban (qui bannit les devineurs de mots de passe).

5. **Teste avant de fermer ta session**, dans un 2e terminal :

```bash
ssh -i ~/.ssh/carbulis_ed25519 deploy@<IP>          # doit marcher
ssh -o PubkeyAuthentication=no deploy@<IP>          # doit être REFUSÉ
```

☐ **Vérifié quand** : la 1re commande marche, la 2e est refusée.
*Si tu es bloquée dehors :* utilise la console web de l'espace client OVHcloud.

## 3. Installer Coolify

Coolify est l'outil qui déploie ton site depuis GitHub. Il a besoin de 2 vCPU, 2 Go de RAM et 10 Go de disque : le VPS suffit largement.

```bash
ssh -i ~/.ssh/carbulis_ed25519 deploy@<IP>
sudo -i
curl -fsSL https://cdn.coollabs.io/coolify/install.sh | bash
```

1. Quand c'est fini, ouvre **tout de suite** `http://<IP>:8000` et crée le compte administrateur (le premier arrivé devient administrateur : fais-le avant qu'un inconnu le fasse). Mot de passe fort, issu du gestionnaire.
2. Copie le fichier `/data/coolify/source/.env` dans ton gestionnaire de mots de passe : sans lui, on ne peut pas restaurer Coolify.
3. Dans *Settings → Advanced*, vérifie que l'**inscription de nouveaux comptes** est désactivée.

☐ **Vérifié quand** : le tableau de bord s'affiche et le serveur « localhost » est joignable.

## 4. Relier le domaine au serveur + HTTPS (à faire après la base de données)

**Ce que fait un enregistrement DNS** (le DNS = l'annuaire d'Internet) :

| Type | Rôle | Ici |
|---|---|---|
| **A** | nom → adresse IPv4 | `carbulis.duckdns.org → <IP>` |
| **AAAA** | nom → adresse IPv6 | seulement si ton VPS a une IPv6 |
| **CNAME** | un nom est l'alias d'un autre | pas nécessaire ici |
| **TTL** | durée de mémorisation de la réponse | court au début |

1. Sur duckdns.org, dans `carbulis`, mets l'`<IP>` (et l'IPv6 si elle existe) puis **update ip**. DuckDNS crée les enregistrements A/AAAA pour toi.
2. Vérifie (les sous-noms `admin.` et `app.` devraient répondre aussi : c'est ce que dit la documentation DuckDNS, à confirmer chez toi) :

```bash
dig +short carbulis.duckdns.org
dig +short admin.carbulis.duckdns.org
```

Si `admin.` ne répond pas, crée dans DuckDNS un nom séparé `carbulis-admin` et utilise-le à la place.

3. **Protéger l'interface Coolify** : *Settings → General → URL* = `https://admin.carbulis.duckdns.org` → **Save**. Le certificat HTTPS se crée tout seul (Let's Encrypt).
4. **Double authentification** : *Profile → Two-factor Authentication → Configure 2FA* (application TOTP sur ton téléphone). Garde les codes de secours hors du serveur.
5. **Fermer les accès directs** (ports 8000, 6001, 6002) maintenant que le domaine marche :

```bash
scp -i ~/.ssh/carbulis_ed25519 scripts/03_fermer_ports_coolify.sh deploy@<IP>:/tmp/
ssh -i ~/.ssh/carbulis_ed25519 deploy@<IP> 'sudo bash /tmp/03_fermer_ports_coolify.sh'
```

☐ **Vérifié quand** (depuis ton ordinateur) : `nc -vz -w3 <IP> 8000` échoue, `nc -vz -w3 <IP> 443` réussit, et `https://admin.carbulis.duckdns.org` s'ouvre avec un cadenas.
*Pourquoi ce script :* le pare-feu classique (UFW) ne bloque pas les ports que Docker ouvre lui-même.

## 5. GitHub

1. Sur github.com : **+ → New organization → Free**, nom `datacarbu`. Dans les réglages de l'organisation, exige la double authentification pour tous les membres.
2. Installe l'outil `gh` (`brew install gh`) puis `gh auth login`.
3. Crée deux petits fichiers texte, un login GitHub par ligne : `membres.txt` (ton équipe) et `profs.txt` (les professeurs, en **lecture seule**).
4. Lance :

```bash
cd scripts
ORG=datacarbu REPO=carbulis VIS=public bash 04_github_organisation.sh
```

Le script crée le dépôt, invite l'équipe avec le droit d'écrire, donne la lecture aux professeurs, et **protège la branche `main`** : plus de push direct, une pull request relue par **un autre membre** est obligatoire.

> **Public ou privé ?** Sur GitHub gratuit, la protection de branche et la détection de secrets de GitHub ne sont complètes que sur un dépôt **public**. Pour un projet d'école sans données confidentielles, je recommande public (`VIS=public`). Si Inès préfère privé, mets `VIS=private` : certaines protections seront refusées (le script affiche un « ⚠ ») et il faudra une offre payante ou GitHub Education. **Décision à valider avec Inès.**

5. Copie le contenu du dossier `depot-modele/` dans ton dépôt (remplace `ORG/equipe` par `datacarbu/equipe` dans `.github/CODEOWNERS`), puis fais ta première **pull request** et fais-la relire par un camarade. Contenu :

| Fichier | À quoi il sert |
|---|---|
| `.gitignore` | Empêche d'envoyer par erreur `.env`, clés, sauvegardes, fichiers de données |
| `.env.example` | Liste les *noms* des variables secrètes, sans valeurs |
| `.github/workflows/securite.yml` | À chaque PR : recherche de secrets (gitleaks) et refus de toute adresse IP de serveur |
| `apps/web/` | L'interface (React + Vite, construite par son Dockerfile ; variables de construction `VITE_DATACARBU_API_URL` et `VITE_DATACARBU_API_KEY`) |

6. **Relier GitHub à Coolify** : *Sources → + Add → GitHub App*, installe-la **uniquement sur le dépôt `carbulis`**. Puis *New → Application → Private repository (GitHub App)* : dépôt `datacarbu/carbulis`, branche `main`, build **Dockerfile**, dossier `/apps/web`, port `80`, **Auto Deploy** activé. Pour l'instant, ne saisis pas de domaine : voir 4bis (le domaine `https://carbulis.duckdns.org` se met ici à l'étape 4).

☐ **Vérifié quand** : une pull request fusionnée sur `main` déclenche un déploiement dans Coolify, et un push direct sur `main` est refusé.

## 4bis. Mettre la page en ligne sans nom de domaine

À faire après l'étape 5 (GitHub relié à Coolify). Quand tu crées l'application dans Coolify, **laisse Coolify choisir l'adresse** : tant qu'aucun domaine n'est configuré, il génère une adresse de test à partir de l'IP du serveur, de la forme `monapp.<IP>.sslip.io`. C'est un service public gratuit qui renvoie vers l'IP contenue dans le nom : rien à créer ni à enregistrer.

1. Dans l'application : onglet **Configuration → Domains** : garde l'adresse générée en `http://` (pas `https://`) : le HTTPS sur ces adresses partagées peut échouer à cause de la limite de certificats de Let's Encrypt. Le **Port exposé** reste `80`.
2. **Deploy**, puis ouvre l'adresse dans ton navigateur.
3. Vérifie le circuit complet : fais une petite pull request (change le texte de la page), fais-la relire et fusionner : Coolify redéploie tout seul.

☐ **Vérifié quand** : la page « en construction » s'affiche et change après une fusion sur `main`.

**Pendant cette phase sans domaine** : l'interface Coolify est encore sur `http://<IP>:8000` (non chiffré). Réduis le risque : crée le compte administrateur immédiatement, mot de passe fort, active la double authentification dès que possible, et **ne reste pas dans cet état plus d'une journée**, car le domaine est gratuit et prend 40 minutes (étapes 1 et 4).

**Quand tu fais le domaine plus tard** : dans l'application, remplace l'adresse sslip.io par `https://carbulis.duckdns.org`, redéploie, et l'ancienne adresse cesse d'être utile.

## 6. Base de données

1. Coolify : projet `carbulis` → *+ New → Database → PostgreSQL*. Choisis une version **égale ou plus récente** que celle de ta base locale (`psql --version`). Garde « **Make it publicly available** » **désactivé** : le port de la base ne doit pas être ouvert. Vérifie qu'un **volume persistant** est attaché (onglet *Persistent Storage*). Copie les identifiants dans le gestionnaire. **Start**.

☐ Test : `nc -vz -w3 <IP> 5432` doit échouer.

2. **Migrer ta base locale** (étape 1) sans ouvrir de port : le fichier passe par SSH.

```bash
# nom du conteneur PostgreSQL
ssh -i ~/.ssh/carbulis_ed25519 deploy@<IP> "sudo docker ps --format '{{.Names}}\t{{.Image}}' | grep -i postgres"
# migration
cd scripts
LOCAL_DB=<ta_base_locale> SSH_TARGET=deploy@<IP> PG_CONTAINER=<nom_du_conteneur> TARGET_DB=<base_cible> bash 05_migrer_base_locale.sh
```

(Si tu préfères utiliser DBeaver : ouvre un tunnel SSH, `ssh -N -L 15432:<IP_INTERNE_DU_CONTENEUR>:5432 deploy@<IP>`, puis connecte-toi à `localhost:15432`. L'IP interne s'obtient avec `sudo docker inspect` sur le conteneur.)

☐ **Vérifié quand** : `bash 06_comparer_comptages.sh local <base>` et la même commande sur le serveur donnent **les mêmes nombres de lignes**.

3. **Sauvegarde quotidienne vers l'extérieur** (budget : environ 0,29 € par mois pour 20 Go). Crée un compte **Scaleway** (double authentification), un **bucket privé** en région Paris, et une clé d'API limitée à ce bucket. Dans Coolify : *Storages → + Add* (type S3, adresse et région indiquées dans la console Scaleway) → **Validate Connection**. Puis, sur la base : *Backups → + New*, fréquence `0 2 * * *`, stockage S3 coché, rétention 14 jours en local et 30 sur S3. Clique **Backup now**.

*Si tu ne veux pas de compte Scaleway pour l'instant* : garde la sauvegarde locale de Coolify et recopie-la chaque semaine sur ton ordinateur. Ça ne respecte pas « stockage externe » : préviens Inès.

☐ **Vérifié quand** : le fichier de sauvegarde est visible dans Coolify **et** dans le bucket.

4. **Test de restauration (obligatoire).** On restaure dans un conteneur jetable : la vraie base n'est pas touchée.

```bash
scp -i ~/.ssh/carbulis_ed25519 scripts/07_test_restauration.sh deploy@<IP>:/tmp/
ssh -i ~/.ssh/carbulis_ed25519 deploy@<IP>
sudo BACKUP_FILE=/chemin/vers/la/sauvegarde PG_IMAGE=postgres:<VERSION>-alpine bash /tmp/07_test_restauration.sh
```

☐ **Vérifié quand** : pas d'erreur et les nombres de lignes sont identiques à ceux de la production. Note le résultat dans le journal. Refais ce test une fois par mois.

## 7. Validation finale

| ☐ | Contrôle | Commande | Attendu |
|---|---|---|---|
| ☐ | DNS | `dig +short carbulis.duckdns.org` | `<IP>` |
| ☐ | HTTPS | `curl -sI https://carbulis.duckdns.org` | `HTTP/2 200` |
| ☐ | Redirection | `curl -sI http://carbulis.duckdns.org` | vers `https://` |
| ☐ | Page | ouvrir dans un navigateur, et sur téléphone | « Le site est en construction » |
| ☐ | Ports fermés | `nc -vz -w3 <IP> 8000` puis `5432` | échec |
| ☐ | SSH durci | `ssh -o PubkeyAuthentication=no deploy@<IP>` | refusé |
| ☐ | Déploiement | fusionner une PR | la page se met à jour |
| ☐ | Sauvegarde | test de restauration | lignes identiques |

## 7bis. (Bonus) Faire travailler Claude avec GitHub et Coolify

**Le principe, simple :** Claude écrit le code dans GitHub, un humain relit, et Coolify met en ligne tout seul. Claude ne touche **jamais** directement au serveur.

```
Toi : « @claude ajoute une page Contact » (dans une issue ou une pull request)
   → Claude propose la modification dans une pull request
   → un camarade relit et fusionne sur main (règle de protection)
   → Coolify déploie automatiquement
```

1. Dans le dossier de ton dépôt, ouvre Claude Code et lance `/install-github-app`. Il installe l'application GitHub de Claude, ajoute le secret d'authentification et prépare une pull request avec le fichier de configuration. Fusionne-la.
2. Pour l'authentification, tu as le choix : une clé d'API (facturée à l'usage) ou, si tu as un abonnement Claude Pro/Max, un jeton d'abonnement (`CLAUDE_CODE_OAUTH_TOKEN`). Il est enregistré dans les *secrets* du dépôt GitHub, jamais dans le code.
3. Ensuite, écris `@claude` dans une issue ou une pull request pour lui demander une modification.

**Garde-fous (important) :**
- La protection de `main` reste active : la pull request de Claude doit être relue par **un autre membre**. Claude ne remplace pas la relecture.
- Les contrôles `gitleaks` et « pas d'adresse de serveur » s'appliquent aussi à son code.
- Ne donne à Claude **ni clé SSH, ni mot de passe, ni accès root**. Le seul chemin vers le serveur est « fusion sur main → Coolify ».

**Option avancée, à ne pas faire maintenant :** il existe des serveurs MCP non officiels qui permettent à Claude de piloter Coolify avec un jeton d'API (voir les logs, redéployer). Un jeton de ce type donne beaucoup de pouvoir : si tu l'essaies un jour, crée un jeton **limité en lecture** et garde-le dans ton gestionnaire de mots de passe.

## Journal (à remplir)

| Date | Étape | Résultat | Preuve (capture, sortie de commande) |
|---|---|---|---|
| | | | |
| | | | |
| | | | |
| | | | |

## En cas de problème

| Problème | À faire |
|---|---|
| Bloquée hors du serveur | Console web de l'espace client OVHcloud |
| Coolify dit « Unreachable » | Vérifier que `PermitRootLogin` est `prohibit-password` (Coolify gère son serveur avec la clé de root) |
| Pas de HTTPS | Attendre la propagation, vérifier `dig`, ports 80 et 443 ouverts |
| Port 8000 encore ouvert après redémarrage | `sudo systemctl status carbulis-docker-fw` puis relancer le script 03 |
| Sauvegarde en échec | Refaire *Validate Connection*, vérifier la clé et le nom du bucket |

## Plus tard

Le serveur de préproduction (VPS-1, `staging`) est prévu dans le document d'architecture : même méthode, avec son propre nom DuckDNS et sa propre base ; il se rattache à Coolify comme serveur distant. À ce moment-là, `main` déploiera staging et la production se fera sur une étiquette de version.

## Sources (consultées le 15 décembre 2026)

Coolify : `coolify.io/docs/installation`, `.../servers/firewall`, `.../how-to/secure-your-server`, `.../security/authentication/2fa`, `.../databases/backups`, `.../security-model` · DuckDNS : `duckdns.org/spec.jsp` · GitHub : `docs.github.com/en/get-started/learning-about-github/githubs-plans`, `github.com/pricing` · Claude Code et GitHub : `code.claude.com/docs/en/github-actions`.

*Non confirmé depuis cet environnement : version d'Ubuntu proposée par OVHcloud, conditions de prix exactes, adresse S3 de Scaleway, sous-noms DuckDNS, disponibilité des protections GitHub selon ton offre.*
