# 2 — DIRECTION ARTISTIQUE

## Concept

**« Le tableau de bord d'un comptoir de location : une seule couleur pour agir, une seule teinte pour alerter, et le reste au service du chiffre. »**

Un cockpit d'agence, pas un template : fond en papier froid, cartes blanches sans ombre décorative, typographie IBM Plex Sans (n+1 : la même famille en arabe, dessinée par le même designer, mêmes proportions, même œil de hauteur d'x). L'écran n'a qu'une seule zone rouge ; c'est celle qu'on clique quand on n'a rien d'autre à faire.

## Trois principes

1. **Le rouge est un geste, pas une ambiance.** Le rouge de marque `#8E1B2B` (grenat profond, teinte 356°, L* 35) n'apparaît que sur le CTA « Nouvelle réservation » et le verrou de marque : deux occurrences à l'écran, jamais trois. Le rouge de danger `#B42318` (rouge orangé, teinte 6°, L* 40) est une teinte différente, un rôle différent : il ne sert qu'à nommer un risque financier ou un retard. Un utilisateur daltonien distingue les deux par la forme du composant (aplat plein à gauche, texte + icône à droite) avant même de distinguer la teinte.
2. **Le chiffre d'abord, la décoration jamais.** Chaque carte KPI se lit dans cet ordre : libellé en petites capitales, valeur en 28 px tabulaire, delta coloré, puis contexte chiffré. Pas de photo, pas d'illustration, pas de graphique décoratif : la sparkline ne s'affiche que si elle existe (donc seulement là où une tendance est mesurable).
3. **Le vide est une information.** Un blanc entre deux blocs dit « ceci est une autre question ». Il n'est jamais comblé par un filet, une pastille ou un dégradé. Les seuls traits de l'écran sont les bordures de carte (`#E5E8ED`, 1 px) et les séparateurs de liste — rien d'autre.

## Ambiance visuelle

- **Neutres tranchés, froids, sans crème.** Échelle `#F7F8FA → #12151B` avec une légère composante bleue (cool gray) : le blanc pur est réservé à la surface des cartes, le canevas est légèrement en retrait. Aucun beige, aucun « warm gray » : c'est le premier marqueur qui trahit un template.
- **Un seul accent froid** : l'information (`#175CD3`) sert uniquement aux statuts « en cours » et à la notice réglementaire. Aucun bleu de décoration.
- **Pas d'ombre portée par défaut** : une carte se détache par son filet et son contraste de surface. L'ombre n'apparaît qu'au survol (`0 1px 3px`) et sur les couches flottantes (commande ⌘K, toasts, tiroir mobile) où elle exprime une élévation réelle.
- **Iconographie unique** : un seul jeu de glyphes linéaires, trait de **1,5 px**, extrémités rondes, grille de 20 px, taille optique 16/18/20. Aucune icône pleine, aucun mélange de familles, aucune icône colorée sauf le point de statut qui l'accompagne.
- **Typographie arabe harmonieuse** : IBM Plex Sans Arabic (même fonderie, mêmes terminaisons), interlignage +8 % en arabe, interlettrage remis à zéro, chiffres toujours en latin tabulaire isolés en `dir="ltr"` — un montant se lit de gauche à droite dans les deux langues.
- **Mouvement discret et fonctionnel** : 120 ms pour un survol, 180 ms pour un panneau, courbe `cubic-bezier(.2,.8,.2,1)`. Rien qui rebondit, rien qui tourne, `prefers-reduced-motion` respecté à la milliseconde.

## Ce que la direction refuse explicitement

Dégradés (surtout violets), glassmorphism et flous d'arrière-plan, emojis, ombres portées lourdes, coins à 20 px, illustrations 3D, dégradés de texte, cartes colorées en aplat pastel, et le fameux « bandeau d'accueil avec illustration » qui signe un template d'admin en une seconde.
