# Menu utilisateur — identité, profil, mot de passe, déconnexion

Ce document décrit le menu ouvert par l'avatar en haut à droite du tableau de
bord (`src/components/shared/user-menu.tsx`).

## ⚠️ Une commande à lancer une seule fois

Le schéma Prisma gagne une colonne : `User.avatarUrl` (photo de profil).

```bash
npm run db:push     # ajoute la colonne à la base (Supabase / PostgreSQL)
npm run db:generate # régénère le client Prisma (inutile après db:push, qui le fait déjà)
```

Tant que cette commande n'a pas été exécutée, **rien n'est cassé** : le menu,
la modification du nom / de l'e-mail, le changement de mot de passe et la
déconnexion fonctionnent ; seules les photos sont indisponibles et un message
explicite invite à lancer `npm run db:push`. Sur Vercel, `prisma generate` est
déjà exécuté par la commande de build (`vercel.json`).

## Contenu du menu

| Bloc | Détail |
| --- | --- |
| 1. Identité | Photo (ou initiales), nom, e-mail, rôle (« Administrateur », « Agent d'agence », « Comptable »), agence, dernière connexion |
| 2. Mon profil | Modifier le **nom**, l'**e-mail** (identifiant de connexion) et la **photo** |
| 3. Mot de passe | Changement avec vérification du mot de passe **actuel** + indicateur de robustesse |
| 4. Déconnexion | Dernier bloc, en rouge, séparé des autres actions. Également disponible en bas de la barre latérale |

Avant, ce menu n'affichait que le nom et l'e-mail : aucune action, et **aucun
moyen de se déconnecter** alors que la session dure 30 jours.

## Routes API

| Route | Rôle |
| --- | --- |
| `GET /api/profile` | Identité du compte **connecté** (+ `hasAvatar`) |
| `PUT /api/profile` | Nom et e-mail (unicité de l'e-mail vérifiée → 409) |
| `POST /api/profile/password` | Mot de passe actuel vérifié en bcrypt, nouveau haché en bcrypt (10) |
| `POST /api/profile/avatar` | Photo en JSON `{ dataUrl }`, re-encodée par sharp en JPEG carré 256 px |
| `DELETE /api/profile/avatar` | Retire la photo |
| `GET /api/users/[id]/avatar` | Sert la photo en binaire (session requise) |

Points de sécurité :

- le compte modifié est **toujours** celui du cookie de session signé : un
  `id` ou un `role` glissé dans le corps de la requête est ignoré ;
- les routes `/api/users/**` restent réservées aux administrateurs ;
- le changement de mot de passe exige le mot de passe actuel, et chaque
  tentative (réussie ou non) est tracée dans le journal d'audit ;
- `password` et `avatarUrl` ne sont jamais renvoyés dans un payload JSON.

## Photo de profil : même principe que les photos de véhicules

1. Le navigateur recadre l'image en carré et la réduit à 256 px
   (`src/lib/avatar-photo.ts`) → corps de requête d'environ 20 Ko, très loin
   des limites de plateforme qui font échouer les envois de photos brutes.
2. Le serveur **re-encode systématiquement** avec sharp (`fit: cover`, JPEG
   qualité 82) : la base ne peut contenir qu'un JPEG minuscule.
3. L'affichage passe par `<img src="/api/users/<id>/avatar?v=<updatedAt>">` :
   le data URL base64 ne transite jamais dans les listes JSON (egress), et
   l'URL versionnée rend le cache navigateur sûr (1 an, `immutable`).
4. Sans photo, la route répond 404 et l'interface affiche les initiales.

## Tests

```bash
npm test    # 107 tests, dont 55 pour ce module
```

- `tests/profile.test.ts` — règles partagées formulaire ↔ API (nom, e-mail,
  mot de passe, initiales, URL de photo, colonne absente).
- `tests/profile-api.test.ts` — routes réelles avec Prisma simulé : contrôles
  d'accès, 409 sur e-mail déjà utilisé, bcrypt, conversion sharp en 256 px,
  en-têtes de cache, dégradation propre si la colonne n'existe pas encore.
