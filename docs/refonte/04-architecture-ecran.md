# 4 — ARCHITECTURE ÉCRAN

Principe directeur : **une question par bandeau, dans l'ordre où le gérant se les pose.** « Que dois-je faire maintenant ? » → « Comment va mon activité ? » → « Que se passe-t-il cette semaine ? ». Toute information n'apparaît qu'une fois ; si elle est déjà ailleurs, elle est supprimée, pas reformulée.

## Wireframe ASCII (1440 px)

```
┌──────────────────────┬───────────────────────────────────────────────────────────────────────────┐
│ ▪ AHMED RED CARS     │  AHMED RED CARS › Tableau de bord   [⌘K Rechercher…]   ◔ ⌘ ع  AB Ahmed  │
│   Gestion d'agence   ├───────────────────────────────────────────────────────────────────────────┤
│                      │  ● LUNDI 23 NOVEMBRE · CASABLANCA                  ┌────────────────────┐  │
│ PILOTAGE             │  Bonsoir Ahmed                                     │ + Nouvelle         │  │
│ ▣ Tableau de bord    │  2 dossiers critiques · 4 à traiter                │   réservation      │  │
│ ▤ Calendrier         │                                                    └────────────────────┘  │
│                      │                                                      ← SEUL ROUGE PLEIN  │
│ OPÉRATIONS           │  Activité du mois                              Rapports ›                  │
│ ⛟ Flotte             │  1er – 23 novembre · comparé à la même période du mois précédent            │
│ ▤ Réservations   (2) │  ┌──────────┬──────────┬──────────┬──────────┬──────────┐                   │
│ ⛭ Clients            │  │ REVENUS  │ TAUX     │ DISPO.   │ IMPAYÉS  │ EN COURS │ 5 KPI            │
│ ⊘ Liste noire        │  │ 286 400  │ 76 %     │ 3        │ 186 352  │ 27       │ + sparkline      │
│                      │  │ +8 % vs… │ −3 pt    │ 6 dès…   │ −12 %    │ +2 %     │ + delta + base   │
│ FINANCE              │  └──────────┴──────────┴──────────┴──────────┴──────────┘                   │
│ ▤ Factures       (2) │                                                                           │
│ ⚒ Maintenance    (1) │  ┌──────────────────────────── 7/12 ────────────┬───── 5/12 ────────────┐  │
│                      │  │ ⚠ À traiter maintenant (2)                   │ Répartition flotte    │  │
│ RISQUES & CONFORMITÉ │  │ 8 dossiers · triés par gravité               │ 38 actifs · 3 libres  │  │
│ ⛨ Sinistres          │  │ ┃ Clio 5 · 34567-C-8  +23 j   4 860 MAD [Clôturer]│ ▬▬▬▬▬▬▬▭▭▭▭▭▭     │  │
│ ⚑ Infractions    (1) │  │ ┃ FACT-0187 Atlas      82 944 MAD [Relancer]  │ ● Louée    27  71 %   │  │
│ ◇ Tasrih-Saeq        │  │ ┃ FACT-0193 Karim Tazi 12 600 MAD [Relancer]  │ ● Réservée  6  16 %   │  │
│                      │  │ ┃ Peugeot 208 · 24680-L-6        [Planifier] │ ● Libre     3   8 %   │  │
│ ADMINISTRATION       │  │ ┃ INF-2025-0092                  [Identifier] │ ⊘ Atelier   2   5 %   │  │
│ ⚙ Paramètres         │  │ ┃ Assurance Duster 13579-K-7     [Planifier] │                       │  │
│                      │  │ 2 de plus, moins urgents          Tout voir › │ Recouvrement          │  │
│ [Replier]            │  └───────────────────────────────────────────────┴───────────────────────┘  │
│                      │                                                                           │
│ AB Ahmed Bennani ⟶   │  ┌───────────────────────── Le jour même ─────────────────────────────┐    │
│   Gérant · CASA      │  │                        [Retours 4] [Départs 4]                        │    │
│                      │  │ +23 j 16:00  Clio 5   34567 C 8  Youssef Amrani  ● En retard        │    │
│                      │  │ +2 j  12:00  Peugeot 308 89012 H 4  Nadia Cherkaoui ● En retard     │    │
│                      │  │ auj.  13:00  Dacia Logan 12345 A 6  Imane Sefrioui ● Retour attendu│    │
│                      │  └────────────────────────────────────────────────────────────────────┘    │
│                      │                                                                           │
│                      │  ┌────────────────── Planning de la flotte · 7 jours ────────────────┐    │
│                      │  │            LUN 23  MAR 24  MER 25  JEU 26  VEN 27  SAM 28  DIM 29 │    │
│                      │  │ Dacia Logan 12345 A 6 ████████████████                            │    │
│                      │  │ Renault Cl…  34567 C 8 ▨▨▨ retour dépassé                         │    │
│                      │  │ Peugeot 2…   24680 L 6 ░░░░░ atelier                               │    │
│                      │  └────────────────────────────────────────────────────────────────────┘    │
│                      │  Pour information  • Vignette 2026 (1er déc.) • Tarif aéroport +5 %   Réglages ›│
└──────────────────────┴───────────────────────────────────────────────────────────────────────────┘
```

## Spécification bloc par bloc

### 1. En-tête (haut de contenu)

- **Sur-titre** : point de statut + `LUNDI 23 NOVEMBRE · CASABLANCA`, en 11 px capitales espacées +0,07 em, couleur `--ck-subtle`. La ville est celle de l'agence du compte, jamais une constante.
- **Salutation** : `Bonsoir Ahmed` — le prénom vient de la session (`guard.user.name`), l'heure est calculée dans `Africa/Casablanca` (`greetingFirst`). Aucun « Bonjour » figé : à 18 h 30, le gérant voit « Bonsoir ».
- **Ligne de statut** : une seule phrase, générée par `statusLine()`, **sans jamais répéter un nombre déjà présent dans les onglets du jour** : `2 dossiers critiques · 4 à traiter · 2 retours dépassés`. Si le compte des retards égale celui des critiques, le troisième segment disparaît (testé : aucun chiffre dupliqué dans la phrase). Quand tout est traité : `Rien d'urgent. La journée est prête.`
- **CTA** : `+ Nouvelle réservation`, **seul aplat rouge plein de l'écran**, aligné sur la première ligne du titre. Un seul bouton primaire, jamais deux.
- Comportement responsive : à moins de 640 px, le CTA descend en pleine largeur sous le statut ; l'ordre de lecture reste salutation → statut → action.

### 2. Bandeau KPI (5 cartes)

| # | KPI | Unité | Contexte affiché | Delta (référence) |
|---|---|---|---|---|
| 1 | Revenus du mois | MAD | `TTC, TVA 20 % incluse` | +8 % vs 1–23 oct. |
| 2 | Taux d'occupation | % | `29 véhicules indisponibles sur 38` | −3 pt vs moyenne oct. |
| 3 | Disponibles aujourd'hui | entier | `6 réservés à partir de demain` | *(pas de delta : la valeur est un instantané)* |
| 4 | Impayés | MAD | `9 dossiers · 2 en recouvrement` | −12 % vs 1er nov. *(inversé : la baisse est verte)* |
| 5 | Locations en cours | entier | `sur 38 véhicules actifs` | +2 % vs lundi dernier |

Règles : maximum **cinq** cartes (testé), jamais six. Sparkline sur 12 points, 64 × 20 px, monochrome sauf le KPI en tension (impayés en danger). Le delta est coloré, jamais la carte. La période de comparaison est écrite en clair à côté du delta ; le bloc titre rappelle la fenêtre (`1er – 23 novembre · comparé à la même période du mois précédent`). Un delta sans référence exploitable n'est pas affiché (`comparableDelta` renvoie `null`, jamais `+100 %` inventé).

### 3. Centre d'action « À traiter maintenant » (7/12)

- **Tri** : gravité (`critical` → `high` → `medium`), puis ancienneté décroissante, puis montant — tri stable (`sortActions`).
- **Six lignes visibles**, les autres comptées honnêtement : `2 de plus, moins urgents` + `Tout voir ›`. Aucun menu caché : chaque ligne porte **son** bouton, visible sans survol (un comptoir travaille au doigt et au clavier).
- **Contenu d'une ligne** : filet de gravité 3 px à gauche, icône de nature (retour, facture, atelier, infraction, assurance), titre = ce qui est en cause + plaque en composant dédié + `+23 j` en retard, détail factuel en une ligne, montant aligné à droite en `dir="ltr"`, bouton d'action.
- **Couverture des cinq familles** : retards de restitution, impayés, maintenance, infractions, échéances documentaires (assurance, vignette, visite technique) — via `ActionKind`.
- **États** : vide (`Tout est traité`), chargement (6 skeletons de ligne), erreur (bloc de reprise — l'action reste possible ailleurs).

### 4. Colonne droite (5/12)

- **Répartition de la flotte** : barre empilée 10 px (louée `--ck-n-800`, réservée `--ck-n-800` à 38 %, disponible `#C4CCD8` plein, atelier hachuré ambre), légende à deux colonnes avec **compte + pourcentage**. Une note en 12 px explique que les 2 immobilisations atelier comptent dans l'occupation : le chiffre le plus contesté de l'écran est aussitôt justifié.
- **Recouvrement** : le chiffre qui fait mal en premier — `Plus ancien impayé : 19 jours` en tête, puis les deux factures avec leur retard, puis `Autres dossiers impayés 90 808 MAD` et `dont TVA collectée (20 %) 31 059 MAD`. Le total (`186 352`) n'est **pas** répété : il vit dans le KPI. La TVA est ce qu'il faut provisionner, pas un ornement comptable.

### 5. « Le jour même » (pleine largeur)

- Deux onglets `Retours 4` / `Départs 4` avec compteurs, `role="tab"`, `aria-selected`.
- Tri par urgence (`sortMovements`) : retard le plus ancien d'abord, puis l'heure.
- Une ligne = heure (+ `+23 j` en danger si retard) · véhicule · **plaque marocaine en trois cellules** (numéro | lettre | préfecture, `dir="ltr"`, chiffres tabulaires) · client · téléphone cliquable · badge de statut · `Reste 4 860 MAD` si solde.
- Actions au survol **et** au focus clavier, avec cible de 44 px sur mobile ; le téléphone reste visible en permanence (c'est l'action la plus fréquente du comptoir).
- Pied de bloc : `2 retards · montants = restes à payer` (pluriel correct, pas de `retard(s)`), et un lien vers le module Réservations.

### 6. Mini-Gantt flotte 7 jours (pleine largeur)

- Colonnes = 7 jours à partir d'aujourd'hui, jour courant cerclé d'encre, week-end marocain légèrement teinté.
- 8 lignes visibles : véhicule + plaque, puis une barre par état (`Loué` plein, `Réservé` en gris surélevé, `Atelier` hachuré ambre). Un retour dépassé est une barre **hachurée rouge en pointillés**, libellée `retour dépassé` — jamais une simple couleur.
- Le temps va de gauche à droite **dans les deux langues** (`direction: ltr` sur la frise uniquement) ; les libellés de ligne restent dans le sens de la langue.
- Légende sous le ruban, y compris « Week-end », pour que rien ne soit deviné. Défilement horizontal sous 720 px plutôt qu'un écrasement.

### 7. Bandeau « Pour information »

Deux notices maximum, séparées par un point, avec un lien unique vers Réglages. C'est le seul endroit de l'écran où une information peut ne pas être actionnable — et il est en bas, en 12 px, sans pastille.

### 8. Barre latérale (coque)

- **5 groupes** : Pilotage · Opérations · Finance · Risques & conformité · Administration. Libellé de groupe en 11 px capitales, filet de séparation quand la barre est repliée.
- **Badges cohérents** : un seul format (pastille 18 px, chiffre tabulaire), deux charges seulement — neutre (volume) et danger (dossier critique). `Réservations 2`, `Factures 2`, `Maintenance 1`, `Infractions 1` proviennent des **mêmes données** que l'écran.
- **Actif sobre** : fond `--ck-selected`, texte encre, filet de 2 px sur le bord d'attaque — pas de barre rouge, pas de dégradé.
- **Repliable** (bouton en pied de barre, état mémorisé), tiroir plein écran sous 1024 px avec fermeture explicite.
- **⌘K / Ctrl+K** : palette de commandes (recherche véhicule, client, plaque, facture) ouverte au clavier, navigation par flèches, `Échap` pour fermer et **restituer le focus** au déclencheur.
- Pied : avatar, nom, rôle, agence, bouton de déconnexion.

## Points de rupture

| Largeur | Grille | Ce qui change |
|---|---|---|
| ≥ 1280 px | 5 KPI + 7/5 | composition de référence ci-dessus |
| 1024 – 1279 px | 3 KPI puis 2 | la colonne droite passe sous le centre d'action, le Gantt reste pleine largeur |
| 768 – 1023 px | 2 KPI | barre latérale en tiroir, en-tête de bloc condensé |
| < 768 px | 1 KPI par ligne | une carte KPI par ligne (valeur jamais tronquée), « Le jour même » en cartes empilées, Gantt défilant, cibles ≥ 44 px, CTA pleine largeur |

## Réorganisation assumée

Le brief proposait le Gantt et la répartition côte à côte. Ils sont **séparés** : la répartition répond à « comment va mon activité ? » (elle monte dans la colonne droite, à côté du centre d'action), le Gantt répond à « que se passe-t-il cette semaine ? » et occupe la dernière bande pleine largeur. Deux questions différentes ne partagent pas une rangée.
