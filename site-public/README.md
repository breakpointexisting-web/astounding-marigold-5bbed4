# AHMED RED CARS — Site public

**Direction artistique : Carnet de route.**

Site public Next.js autonome, distinct de l’application de gestion située à la racine du dépôt. Identité papier / ivoire / encre / rouge laqué, responsive et bilingue français / arabe.

- [Système visuel et audit](./DESIGN-SYSTEM.md)
- [Origine du code et périmètre](./SOURCE.md)
- [Rapport de vérification](./VALIDATION.md)
- [Intégration métier héritée](./INTEGRATION.md)

## Lancer le site public

Depuis la racine du dépôt :

```bash
cd site-public
npm ci
npm run dev
```

Le serveur écoute sur `0.0.0.0:3000`, avec les origines de prévisualisation autorisées. Aucun appel navigateur ne pointe vers un backend `localhost` : les API utilisent des chemins relatifs.

Le `npm run dev` de la racine continue de lancer **l’application de gestion**, pas le site public.

### Sans base de données

Aucune variable n’est nécessaire pour l’aperçu. Le site utilise les véhicules et tarifs de repli du site initial. Les demandes restent en mémoire et disparaissent au redémarrage. Le contact répond explicitement en mode démonstration.

Les scénarios de démonstration ne déclenchent pas d’envoi réel à l’agence. Ne saisissez pas de documents d’identité réels pour tester l’aperçu.

### Avec la base partagée

Renseigner les variables du **sous-projet** à partir de `.env.example`, sans copier ni versionner de secrets :

- `DATABASE_URL` / `DIRECT_URL` : base PostgreSQL partagée avec la gestion ;
- `NEXT_PUBLIC_SITE_URL` : URL canonique du site public ;
- coordonnées publiques, si nécessaire ;
- variables d’envoi, de signature et de revalidation utilisées par l’intégration existante.

Les coordonnées issues de `AgencySettings` restent prioritaires. Les routes du site, le schéma partagé et la revalidation périodique sont conservés.

## Vérifications

```bash
npm run lint
npm run typecheck
npm run build
```

Tests navigateur :

```bash
npx playwright install chromium
npm run test:e2e
```

La suite lance son serveur local de démonstration sur le port 3100. Pour tester un serveur de démonstration déjà lancé :

```bash
E2E_BASE_URL=http://127.0.0.1:3000 npm run test:e2e
```

Les tests de mutation exigent la présence de l’avertissement de démonstration avant tout envoi. Ils ne doivent pas être exécutés contre la production. `PLAYWRIGHT_EXECUTABLE_PATH` et `PLAYWRIGHT_LAUNCH_ARGS` permettent d’utiliser un Chromium fourni par un environnement de CI.

## Déploiement

**Choisir `site-public` comme Root Directory** dans le projet d’hébergement du site public. Ne pas changer le Root Directory du projet de gestion.

- Installation : `npm ci`
- Build : `npm run build`
- Démarrage Node : `npm run start`

Les fichiers `vercel.json`, `DEPLOY.md` et `INTEGRATION.md` issus du site initial restent dans ce sous-projet. Les routes cron, signature et revalidation conservent leurs chemins.

Avant publication :

1. Vérifier les variables et l’accès à la base en préproduction.
2. Vérifier le stockage des messages de contact (`Notification`) ; une indisponibilité renvoie maintenant une erreur visible, pas un faux succès.
3. Tester un cycle de réservation, confirmation et signature avec les services réels.
4. Remplacer les témoignages de présentation par des avis autorisés et vérifiés.
5. Valider les conditions commerciales héritées, les horaires et les coordonnées.
6. Charger les photographies réelles de la flotte. Les illustrations de modèles fournies sont signalées et ne remplacent jamais une photo réelle disponible.

Les nouveaux visuels locaux sont générés, optimisés en WebP et documentés dans le système visuel. Aucun gradient décoratif, police distante, tracker supplémentaire ou bibliothèque de composants non personnalisée n’a été ajouté.

### Rappels automatiques hérités

Le cron de rappel n’a pas été validé. Avant de l’activer avec des emails réels,
sécuriser son authentification et vérifier le refus des appels non autorisés.
Le handler hérité autorise les appels sans secret quand `CRON_SECRET` est absent ;
le chemin JSON du planificateur ne doit pas être supposé interpoler ce secret.
Voir la section « Emails transactionnels » de [DEPLOY.md](DEPLOY.md).

## Publication de cette révision

La version refondue est dans le dossier `site-public/` de la branche
`arena/01a098e8-astounding-marigold-5bbed4`.

Les statuts GitHub de la branche publique d’origine identifient le projet Vercel
[`ahmedredcars.ma`](https://vercel.com/oldtechnologic-8691/ahmedredcars.ma).
Le projet `astounding-marigold-5bbed4` sert le portail de gestion : **ne pas modifier
ses réglages et ne pas y déployer le site public**.

Pour publier depuis le tableau de bord Vercel, après les vérifications de
préproduction ci-dessus :

1. Ouvrir et confirmer le **projet public** `ahmedredcars.ma`.
2. Définir son **Root Directory** sur `site-public`.
3. Utiliser la branche `arena/01a098e8-astounding-marigold-5bbed4` comme source de
   cette publication, avec les commandes `npm ci` et `npm run build`.
4. Vérifier les variables de production existantes du projet public, sans les
   copier dans le dépôt ni dans un message.
5. Créer un **nouveau déploiement de production** de cette révision. Ne pas
   simplement redéployer un ancien build : il conserverait l’ancienne interface.
6. Vérifier le domaine public, le catalogue réel et les formulaires après publication.

Si cette branche devient la source habituelle du site public, ajuster également
le suivi de sa branche de production dans ce projet Vercel. L’ancienne branche
`site-public` ne contient pas le nouveau sous-dossier et ne peut pas être utilisée
avec ce Root Directory sans y intégrer la nouvelle structure.

**État lors de la préparation de cette publication :** le build et les vérifications
locales sont validés. La connexion au service Vercel depuis l’environnement de travail
a échoué avant l’authentification ; aucun nouveau déploiement de production n’y a
été lancé. Aucun mot de passe ni token d’hébergement n’est stocké dans le dépôt.

<!-- Redeploy trigger: production deploy after PR #701 merge (2026-12-09) -->
