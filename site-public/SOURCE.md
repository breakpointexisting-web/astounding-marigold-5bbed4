# Provenance et périmètre

Le checkout initial de cette session contient **l’application de gestion**, alors que la demande confirmée porte exclusivement sur **le site public**.

Le code du site public a été récupéré, sans changement de branche de travail, depuis :

- Dépôt : `oldtechnologic-code/astounding-marigold-5bbed4`
- Référence distante consultée : `site-public`
- Commit source : `01c9717d26863588f56c056fc152d5e4ead202b2`

Il est isolé dans ce dossier `site-public/`, avec ses propres dépendances, son alias TypeScript, ses styles, ses pages, ses API et sa configuration de déploiement. Aucune donnée privée de `db/export` ni aucun fichier d’environnement réel n’a été copié dans le site.

## Application de gestion préservée

Aucun écran, style, composant, schéma ou endpoint de l’application à la racine n’est modifié. Seules deux exclusions de tooling sont ajoutées à la racine :

- `tsconfig.json` exclut `site-public` pour éviter d’analyser le sous-projet avec l’alias de l’application de gestion ;
- `eslint.config.mjs` exclut `site-public/**`, qui possède sa propre configuration ESLint.

## Connexions conservées

Le site conserve les routes publiques de catalogue, disponibilités, réservations, contact, signature et revalidation, ainsi que l’accès PostgreSQL partagé. Les chemins de pages ne changent pas.

Aucune migration ni connexion à la base de production n’a été effectuée pendant les vérifications de la refonte.

La révision à publier est conservée sur `arena/01a098e8-astounding-marigold-5bbed4`. L’envoi de cette branche sur GitHub et le déploiement Vercel sont deux opérations distinctes : un commit ou un push ne constitue pas, à lui seul, une publication du site public. Voir [README.md](README.md#publication-de-cette-révision).

## Ajustements fonctionnels liés à la qualité de l’interface

- Dates et lieu transmis du hero jusqu’à la réservation.
- Devis invalidé lors d’un changement ; requêtes obsolètes annulées ; reprise après erreur.
- Dates vides ou invalides gérées sans crash, et rejetées par les endpoints concernés.
- Confirmation inconnue traitée comme un état absent, pas comme une réussite.
- Formulaire de contact : retour d’échec si le message n’a pas été stocké.
- Requêtes et confirmations de démonstration explicitement signalées ; aucun envoi externe pour les réservations en mémoire.
- Navigation mobile, formulaires, dialog photographique et états accessibles.
- Repli hors ligne immédiat sans connexion PostgreSQL implicite lorsqu’aucune URL de base n’est configurée.

Ces ajustements ne remplacent pas un audit de sécurité complet du backend hérité. Le fonctionnement avec la base réelle, les emails et les liens de signature valides doit être testé dans l’environnement de préproduction habituel.
