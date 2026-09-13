# Vérification de la refonte

**13 septembre 2026 · Site public uniquement**

## Résultats

| Contrôle | Résultat |
|---|---|
| `npm run lint` | Réussi, sans avertissement |
| `npm run typecheck` | Réussi |
| `npm run build` | Réussi — Next.js 15.5.25, pages statiques et routes dynamiques générées |
| Suite navigateur sur le serveur de développement | 35 / 35 réussis |
| Suite navigateur sur le build de production (`next start`) | 35 / 35 réussis — dernière exécution : 52,8 s |
| Violations axe sur les écrans et états testés | Aucune, pour les règles WCAG 2 A / AA et WCAG 2.1 AA activées |
| Débordements horizontaux dans les scénarios testés | Aucun |
| Erreurs JavaScript sur les pages contrôlées | Aucune |
| Écrans, composants, styles et API de la gestion | Inchangés ; vérification du diff effectuée |

## Parcours couverts

Les douze routes suivantes sont testées à 1 440 et 390 px :

- Accueil ;
- catalogue ;
- fiche Renault Clio 5 ;
- services ;
- agence ;
- contact ;
- FAQ ;
- conditions ;
- confidentialité ;
- réservation ;
- lien de signature invalide ;
- référence de confirmation inconnue.

Contrôles additionnels :

- Layout à **320, 768, 1 024, 1 280 et 1 920 px** sur accueil, catalogue, contact et réservation.
- Recherche → catalogue → fiche → réservation : dates et lieu conservés.
- Catégories, transmission, prix maximum, tri et remise à zéro.
- État vide du catalogue et action de sortie.
- Ouverture du dialog photo, focus initial, Échap et restitution du focus.
- Date vide, erreur de disponibilité, reprise et mise à jour du tarif après sélection d’option.
- Création d’une réservation **de démonstration**, affichage du récapitulatif et contrôle d’accessibilité de ce dernier.
- Échec réseau du contact, conservation du message, nouvelle tentative et réussite explicitement non transmise en mode démo.
- FAQ, navigation entre témoignages et sélection de véhicules d’accueil.
- Menu mobile avec focus géré et arrière-plan `inert`.
- Arabe RTL, préférence conservée après rechargement, contrôles de layout et axe sur les pages principales.
- Préférence de mouvement réduit et lien d’évitement.
- Page 404 et absence de faux message de réussite pour une référence inexistante.

La suite attend les états visibles de l’interface et le chargement des polices, plutôt qu’un silence réseau global : le prefetch de navigation de Next.js peut continuer en arrière-plan en production.

## Conditions d’exécution

- Chromium automatisé par Playwright, fuseau `Africa/Casablanca`.
- Même code de pages et mêmes API que le site, alimentés par le repli de démonstration hérité.
- Aucun secret ni base de production utilisé.
- Les tests d’envoi vérifient la présence de l’avertissement de démonstration avant de soumettre leurs données fictives.
- Les retours d’échec réseau sont simulés uniquement dans les tests concernés.
- L’aperçu final utilise **le build de production**, lié à `0.0.0.0:3000`.

## Limites à ne pas confondre avec une validation de production

Ces contrôles ne constituent ni une certification exhaustive d’accessibilité, ni un audit de sécurité, ni une validation juridique des conditions commerciales.

Restent à vérifier dans l’environnement de préproduction habituel :

1. L’accès à la vraie base, les catégories et les photos réelles.
2. Le stockage des messages de contact dans `Notification`.
3. Les emails et notifications configurés.
4. La signature d’un contrat avec un lien valide et autorisé.
5. Les interactions sur appareils iOS / Android physiques et autres moteurs de navigateur.
6. Les témoignages vérifiés, les droits des contenus et les informations commerciales héritées.
7. L’authentification et la configuration du cron de rappel hérité avant son activation avec des emails réels ; voir `DEPLOY.md`.

Le site indique les illustrations et les données de présentation. Aucun déploiement commercial n’a été effectué.
