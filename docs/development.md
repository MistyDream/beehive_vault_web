# Environnement de développement

## Objectif

L'environnement local démarre les trois services nécessaires au client web :

1. PostgreSQL 18 sur `127.0.0.1:5432` ;
2. l'API Rust sur `127.0.0.1:8080` ;
3. Nuxt sur `http://127.0.0.1:3000`.

Process Compose orchestre leur démarrage, vérifie leur disponibilité et les arrête dans l'ordre inverse. Son interface de contrôle utilise le port local `9090` pour ne pas entrer en conflit avec l'API.

## Prérequis

- Rust stable ;
- Node.js 20 ou plus récent ;
- Corepack avec Yarn 4 ;
- PostgreSQL 18 installé avec Homebrew ;
- Process Compose.

Installer Process Compose avec :

```bash
brew install f1bonacc1/tap/process-compose
```

Caddy n'est pas encore nécessaire. Il sera ajouté dans une seconde étape lorsque l'application fonctionnera correctement sur ses ports locaux.

## Première préparation

Créer les fichiers d'environnement locaux s'ils n'existent pas encore :

```bash
cp .env.example .env
cp ../beehive_vault_api/.env.example ../beehive_vault_api/.env
```

Au premier démarrage de PostgreSQL, préparer le rôle et les bases depuis le dépôt de l'API :

```bash
cd ../beehive_vault_api
./scripts/setup-postgres.sh
```

Cette préparation est réentrante. L'API applique ensuite automatiquement ses migrations au démarrage.

## Démarrer et arrêter l'environnement

Démarrer tous les services en arrière-plan depuis le dépôt web :

```bash
./scripts/dev-up.sh
```

Ouvrir l'interface Process Compose pour consulter leur état et leurs journaux :

```bash
./scripts/dev-attach.sh
```

Quitter cette interface avec `q` ne coupe pas les services. Pour tout arrêter :

```bash
./scripts/dev-down.sh
```

L'application est disponible sur `http://127.0.0.1:3000` lorsque les trois processus sont prêts.

## PostgreSQL

Si un serveur répond déjà sur `127.0.0.1:5432`, Process Compose le réutilise et ne l'arrête pas avec les autres services.

Sinon, il lance directement le serveur PostgreSQL 18 installé par Homebrew. Par défaut, le cluster attendu se trouve dans le répertoire `var/postgresql@18` de Homebrew. Un autre emplacement peut être fourni avec la variable `BEEHIVE_POSTGRES_DATA_DIR`.

Après un arrêt brutal, PostgreSQL peut laisser un fichier `postmaster.pid` alors que le processus correspondant n'existe plus. Le script refuse de supprimer automatiquement ce fichier : il indique le chemin et le PID à vérifier afin d'éviter d'endommager un serveur encore actif.

## Routage de l'API

Le navigateur n'appelle jamais directement `127.0.0.1:8080`. Il utilise les routes même origine de Nuxt, qui relaie les requêtes vers la valeur privée `NUXT_API_BASE`.

La configuration locale attend :

```dotenv
NUXT_API_BASE=http://127.0.0.1:8080
```

## Parcours navigateur du MVP

Le [scénario](../test/e2e/journey.mjs) utilise le serveur Nuxt compilé et l’API Rust réelle. Il rejoue toutes les étapes sur ordinateur (1 440 × 900), puis au format mobile (390 × 844) dans Chrome sans interface graphique. Il ouvre la version anglaise pour stabiliser les libellés et les montants. Il vérifie le passage du titre au premier champ avec Tab, utilise Espace pour les boutons radio et Entrée pour les liens et les validations.

### Préparer et lancer

1. Utiliser les branches d’intégration Web et API compatibles. Le contrat API de référence est celui du commit `4bc3fddf4a6dddc17adea5996a7ce17cda6a30c3`.
2. Sur macOS ou Linux, rendre `initdb` et `pg_ctl` de PostgreSQL 18 accessibles dans le `PATH`. Utiliser un compte non privilégié et définir `TMPDIR` sur un répertoire privé au chemin court sous `/tmp` pour respecter la limite de longueur des sockets Unix. Aucun service ni rôle PostgreSQL préexistant n’est nécessaire. La préparation de la base de développement et Process Compose ne sont pas requis.
3. Depuis le dépôt API voisin, exécuter `cargo build --bin beehive_vault_api`. Pour un autre emplacement, définir `VAULT_API_BIN` avec le chemin absolu du binaire. Par défaut, le scénario utilise `../beehive_vault_api/target/debug/beehive_vault_api`.
4. Utiliser un Chrome ou Chromium récent. Sur macOS, le lanceur cherche Google Chrome dans `/Applications`. Sur Linux, il cherche `chromium` dans le `PATH`. La variable `CHROME_BIN` permet d’indiquer un autre exécutable. Le pilotage utilise le canal privé du protocole DevTools de Chrome.
5. Depuis la racine Web, préparer le client et lancer le parcours avec les commandes suivantes. Refaire la compilation après chaque modification de l’application.

```bash
corepack yarn install --immutable
corepack yarn build
corepack yarn test:mvp
```

Pour chaque format, le lanceur crée un dossier privé `vault-…` dans `TMPDIR`. Le profil Chrome réside dans `chrome`. Dans `pg`, `initdb` crée un cluster vierge avec le rôle local `vault_mvp`. Le serveur lancé par `pg_ctl` écoute uniquement sur un socket Unix privé dans ce même sous-dossier. L’URL PostgreSQL transmise à l’API cible la base `postgres` avec le répertoire du socket comme paramètre `host`. L’API applique ses migrations au démarrage.

L’API et Nuxt écoutent sur deux ports libres de `127.0.0.1`. Le lanceur impose l’adresse de cette API dans `NITRO_API_BASE` et `NUXT_API_BASE` pour le processus Nuxt, même si ces variables sont déjà définies. Il vérifie que `/api/households` renvoie une liste vide avant toute saisie. Les écritures passent par les formulaires. Des lectures indépendantes via le proxy Nuxt contrôlent ensuite les données enregistrées.

### Résultats attendus

Le foyer `Demo household` utilise l’euro et le fuseau `Europe/Paris`. Les rapprochements datent du 31 juillet 2025 pour que toutes les opérations d’août modifient les soldes.

- `Checking` commence à 500,00 € et `Savings` à 100,00 €.
- `Payroll` apporte 300,00 € et `Rent` coûte 40,25 €. Le transfert `Reserve` envoie 125,00 € vers `Savings`.
- Le [relevé CSV](../test/e2e/statement.csv) ajoute la dépense `Market` de 12,50 €, ensuite classée dans `Demo groceries`.
- La vue d’ensemble affiche 622,25 € et 225,00 €, soit 847,25 € de patrimoine net sans dette.
- Le rapport d’août 2025 affiche 300,00 € de revenus, 52,75 € de dépenses et +247,25 € de flux net. Les liens retrouvent les écritures de chaque nature et catégorie. La liste du mois contient aussi le transfert, une seule fois.

### Diagnostic et nettoyage

- **0** — Le lanceur affiche `PASS 1440x900` puis `PASS 390x844` après le nettoyage de chaque format.
- **1** — `FUNCTIONAL` indique un écart sur le parcours, une valeur ou un lien. Lors des relectures, une réponse HTTP 4xx, un JSON invalide ou une structure inattendue comme un rapport `null` relèvent aussi de ce diagnostic. Consulter la dernière étape, le format et l’assertion.
- **2** — `ENVIRONMENT` indique un problème de préparation, de communication ou de nettoyage. Une connexion interrompue ou une réponse HTTP 5xx lors d’une relecture relève de ce diagnostic. Vérifier les exécutables, les droits PostgreSQL et les journaux des serveurs.

Le lanceur s’arrête au premier échec. Après chaque parcours, y compris en cas d’erreur, il arrête Chrome, Nuxt, l’API puis PostgreSQL et supprime le dossier temporaire complet. Pour contrôler le nettoyage, vérifier que le chemin annoncé par `Initializing PostgreSQL in` et son dossier parent `vault-…` ont disparu. Une nouvelle exécution repart de zéro.

Les tests rapides `corepack yarn test test/unit/mvp-browser.spec.ts` vérifient le fichier CSV, la comparaison décimale, les filtres, la configuration du socket, l’arrêt d’un processus enfant et le nettoyage des dossiers sans lancer les services.
