# MASTER — Système de design verrouillé

> Contrat de référence pour la refonte du Centre de pilotage.
> Dérivé de `DESIGN.md` (état mesuré de l'existant), `AUDIT.md` (mesures), `PRODUCT.md` (métier).
> **Directive « Brand DNA lock »** : les couleurs de marque ne changent pas. Ce document
> n'invente aucune teinte ; il fixe l'échelle, la hiérarchie et les contrats de composants.

---

## 0. État : appliqué / proposé

| | Statut |
|---|---|
| Palette et rôles de couleur | **Appliqué** — déjà en place, contrastes mesurés conformes |
| Échelle d'espacement | **Proposé** — à introduire comme jetons additifs (voir `REDESIGN_IDEAS.md`) |
| Échelle typographique réduite | **Proposé** |
| Points de rupture canoniques | **Proposé** — 16 existants conservés en alias pendant la transition |
| Contrats de composants | **Appliqué** — décrit ce que la refonte implémente |
| Composition du tableau de bord | **Appliqué** — direction A retenue (voir §9) |

Règle : tout ce qui est « proposé » est **additif**. Aucun jeton existant n'est retiré tant qu'un
composant le lit encore. La retraite de `--ck-*` est documentée mais **non exécutée**.

---

## 1. Brand DNA — verrouillé

Trois éléments d'identité, **immuables** dans cette refonte :

| Rôle | Clair | Sombre | Usage |
|---|---|---|---|
| Grenat de marque | `#8E1B2B` | `#C22E42` | Marque, action principale, accents forts |
| Lime Showroom | `#c3ff2e` | `#c3ff2e` | Identité secondaire — **filet ou accent, jamais texte sur clair** |
| Neutres | `#101828` → `#FFFFFF` | `#F2F4F7` → `#0C0E12` | 90 % de la surface |

**Interdits** : introduire une quatrième teinte d'identité ; remplacer le grenat par un rouge
générique ; utiliser le lime comme couleur de texte sur fond clair (contraste insuffisant).

---

## 2. Couleur — rôles et contrastes mesurés

Méthode : conversion `oklch` → sRGB implémentée et **validée** (elle reproduit `#8E1B2B` du bundle
déployé). Mesures complètes dans `AUDIT.md`.

| Paire | Ratio | Verdict |
|---|---|---|
| `--ds-ink` / fond (clair) | 17,75:1 | AAA |
| `--ds-muted` / fond (clair) | 7,69:1 | AAA |
| `--ds-subtle` / fond (clair) | 4,96:1 | AA |
| `--ds-brand` / fond (clair) | 8,97:1 | AAA |
| Blanc / `--ds-brand` (bouton clair) | 8,97:1 | AAA |
| Blanc / `--ds-brand` (bouton sombre) | 5,58:1 | AA |
| `--ds-brand` / fond (sombre) | **3,46:1** | AA **grand texte / UI uniquement** |
| `--ds-line` / fond | **1,20–1,21:1** | Décoratif — voir §2.1 |

Plage globale des paires de texte : **4,96:1 → 17,75:1**, conformes AA et au-delà.

### 2.1 Deux règles, pas deux correctifs

1. **`--ds-brand` en texte sur fond sombre** : réservé au **grand texte** (≥ 19 px gras / 24 px) et
   aux éléments d'interface, où le seuil est 3:1. Pour du petit texte sur fond sombre, utiliser
   `--ds-ink`. Ne pas éclaircir le grenat pour « corriger » un chiffre.
2. **`--ds-line`** : à 1,20:1 c'est un **filet décoratif**. Là où il est la **seule** frontière
   visible d'un contrôle interactif, une seconde affordance est obligatoire (fond `--ds-sunken`,
   ou `--ds-line-strong`). C'est une règle d'usage, pas un changement de jeton.

---

## 3. Typographie

Une seule famille système (`ui-sans-serif, system-ui, …`). Échelle réduite de 8 crans implicites à
**9 crans documentés** :

| Cran | Taille | Interligne | Usage |
|---|---|---|---|
| `--t-hero` | 24 px | 1.2 | Titre de page (`Bonsoir Ahmed`) |
| `--t-h1` | 20 px | 1.25 | Titre d'exception, titre de carte fort |
| `--t-h2` | 16 px | 1.3 | En-tête de carte |
| `--t-body` | 14 px | 1.45 | **Corps par défaut** |
| `--t-sm` | 13 px | 1.4 | Lignes de tableau, libellés secondaires |
| `--t-xs` | 12 px | 1.35 | Métadonnées, horodatages |
| `--t-label` | 11 px | 1.3 | Étiquettes capitales (`letter-spacing: .075em`) |
| `--t-num` | 32 px | 1.1 | Chiffre de KPI — **chiffres tabulaires obligatoires** |
| `--t-num-lg` | 44 px | 1.05 | Chiffre du panneau d'exception uniquement |

Règles : **un seul cran de titre par carte** (fin du double titre) ; tout nombre aligné en colonne
utilise `font-variant-numeric: tabular-nums` ; poids `700` réservé aux chiffres, `650` aux titres.

---

## 4. Espacement — échelle 4 px

Base `4`. Jetons additifs :

`--s-1:4px · --s-2:8px · --s-3:12px · --s-4:16px · --s-5:20px · --s-6:24px · --s-8:32px · --s-10:40px · --s-12:48px · --s-16:64px`

| Contexte | Valeur |
|---|---|
| Padding interne de carte | `--s-4` (16 px) |
| Gouttière entre cartes | `--s-4` (16 px) |
| Padding de ligne de liste | `--s-2 --s-4` |
| Marge entre sections majeures | `--s-5` (20 px) |
| Padding de page | `--s-6` (24 px) |

Interdit : une valeur `px` d'espacement qui n'est pas dans l'échelle. (Dette actuelle : 5 295 `px`
codés en dur.)

---

## 5. Rayon, élévation, mouvement

**Rayon** — 3 jetons, conservés : `--radius-ctl: 10px`, `--radius-card: 16px`, `--radius-pill: 999px`.

**Élévation** — 3 niveaux, plat par défaut (conforme à l'existant) :

| Niveau | Usage |
|---|---|
| `0` | Défaut — bordure `--ds-line`, **aucune ombre** |
| `1` | Survol / carte active — ombre douce |
| `2` | Superposition — menu, infobulle, dialogue |

Une carte n'a jamais à la fois une bordure forte **et** une ombre marquée.

**Mouvement** — durées existantes conservées : `150ms` (retour d'état), `200ms` (base),
`250ms` (entrée). Courbe `ease-out`. Aucune animation ajoutée sur le tableau de bord :
il s'agit d'un écran de consultation dense.

---

## 6. Points de rupture canoniques

Remplacer 16 valeurs dont 3 quasi-doublons (`639`/`640`, `767`/`767.98`, `1023`/`1023.98`/`1024`)
par **5 paliers** :

| Palier | Valeur | Cible |
|---|---|---|
| `xs` | 380 px | Très petit mobile |
| `sm` | 640 px | Mobile paysage |
| `md` | 768 px | Tablette portrait |
| `lg` | 1024 px | Tablette paysage / petit portable |
| `xl` | 1280 px | Portable et au-delà |

Les 16 existants restent en alias le temps de la transition — un remplacement brutal casserait des
mises en page non testées. Voir `REDESIGN_IDEAS.md` (garde-fou CI).

---

## 7. Contrats de composants

| Composant | Règle |
|---|---|
| **Carte** | Un seul titre. En-tête séparé par un filet. Padding `--s-4`. Plat par défaut. |
| **KPI** | Libellé capital + chiffre tabulaire + précision. **Jamais** de chiffre sans unité. |
| **Ligne de liste** | Filet de sévérité à gauche + titre + contexte + valeur alignée à droite. |
| **Étiquette de statut** | Forme + texte, jamais la couleur seule (accessibilité daltonisme). |
| **Puce de filtre** | Compte toujours visible à côté du libellé. |
| **Tableau** | En-têtes capitales 11 px, `tabular-nums`, immatriculations en chasse fixe. |
| **Exception** | Un seul bloc plein de la page. Le reste est neutre. |

---

## 8. Densité

Hauteurs de contrôle : `32px` (compact, barres d'outils) · `36px` (défaut) · `44px` (tactile).
Cibles tactiles ≥ 44 px sur mobile. Sur ordinateur de comptoir, densité **confortable** :
lignes de liste à 40–44 px, tableaux compacts.

---

## 9. Composition du Centre de pilotage (override de page)

**Direction retenue : A — « Salle de contrôle »** (variante A + présence du panneau d'exception de B).
Justification : la hiérarchie est obtenue par la **structure** (filets, alignement, densité
maîtrisée) et non par la couleur ; la couleur est réservée aux **exceptions**. C'est ce qui
correspond à « hiérarchie assurée, densité calme ». Réversible : l'aperçu conserve le sélecteur
de direction.

Ordre de lecture imposé, du plus fort au plus faible :

1. **Bandeau d'exception** — le seul bloc plein. Une seule action critique à la fois. S'il n'y a
   aucune exception, le bandeau **disparaît** (l'espace n'est pas gaspillé).
2. **Bande de 5 KPI** — une seule rangée, filets verticaux, ordre figé :
   CA du mois (TTC) · Taux d'occupation · Disponibles · Factures à encaisser · À facturer.
3. **Actions prioritaires** (2/3) + **Mouvements du jour** (1/3).
4. **Réservations TTC cumulées** · **Performance & Finances** · **Planning de flotte**.

**Contraintes non négociables** : les 27 tuiles existantes sont conservées, aucune métrique
nouvelle n'est introduite, chaque valeur vient de la requête existante (voir
`REDESIGN_LOGIC_MAP.md`). La barre latérale conserve les 4 sections, les compteurs et la
restriction par rôle. Le libellé de l'utilisateur viendra de `roleLabel(...)` — « Gérant » est un
artefact de fixture, à ne pas propager.

### Blocs permission-gated à conserver tels quels

Widget « secondaire » (duplication signalée dans `A_VERIFIER.md`) et blocs conditionnels : la
refonte **ne touche pas** leur logique d'affichage.

---

## 10. Ce que ce document refuse de faire

- Modifier une teinte de marque.
- Retirer un jeton encore utilisé.
- Introduire une métrique, un graphique ou une action qui n'existe pas déjà.
- Corriger les anomalies d'infection relevées dans `A_VERIFIER.md` (elles sont consignées, pas
  traitées).
- Déployer en production.
