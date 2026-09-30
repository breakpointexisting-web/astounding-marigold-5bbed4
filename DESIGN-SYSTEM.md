# AHMED RED CARS — Système visuel

> Direction artistique : **« Premium clean automotive SaaS »** — alignée sur la
> page de connexion redesignée et le site public : propre, premium, bordures
> fines (1 px), ombres quasi nulles, rayons 12 px (éléments) / 16 px (cartes),
> police **Plus Jakarta Sans** (repli système), chiffres tabulaires, plaques et
> références en monospace, montants `Intl.NumberFormat` à espace insécable
> (« 15 876 MAD »).

Ce document décrit le *système*, pas une liste de couleurs. Chaque token a un
rôle, chaque surface une raison, chaque couleur une quantité autorisée.

L'objectif explicite : une interface **lisible plusieurs heures d'affilée** —
clean, calme, aérée, premium — sans beige dominant, sans palette terreuse,
sans contraste brutal.

---

## 1. Hiérarchie des surfaces

C'est la règle la plus importante du système. L'ivoire **n'est plus un fond** :
c'est une note de chaleur ponctuelle.

| Rang | Rôle | Token | Valeur (clair) | Valeur (sombre) | Où |
|---|---|---|---|---|---|
| 1 | Fond général | `--paper` / `--background` | `#f4f4f2` | `#0a0b0d` | `body`, fond de toutes les pages |
| 2 | Cartes & surfaces de travail | `--card` / `--paper-raised` | `#ffffff` | `#14161a` | cartes, modales, popovers, header |
| 3 | Neutre — relais | `--paper-deep` / `--muted` / `--accent` | `#ececef` / `#eef0f2` / `#e9ebee` | `#1c1f24` / `#1a1d22` / `#22262c` | `bg-secondary`, puces, pistes, hover |
| 4 | Texte principal | `--ink` / `--foreground` | `#101216` | `#f3f4f6` | titres, données |
| 5 | Texte secondaire | `--muted-foreground` | `#5c626c` | `#9ba1ab` | métadonnées, libellés |
| 5b | Bordures (1 px) | `--border` | `#e2e4e8` | `#272b32` | cheveu des cartes, séparateurs |
| 6 | Navigation | `--sidebar` | `#ffffff` | `#0d0e11` | sidebar, drawer, barre mobile : panneau clair |
| 7 | **Rouge** — signature | `--brand` / `--primary` | `#b5122b` | `#cf3149` | boutons principaux, onglet actif, logo |

Lecture attendue, immédiate :

```
FOND CLAIR (#f4f4f2)  →  CARTE BLANCHE (#fff)  →  CONTENU SOMBRE (#101216)  →  ACCENTS COLORÉS
```

- Les cartes sont blanches, avec un cheveu neutre (`--border: #e8e8e6`) et une
  ombre à peine perceptible. Le contraste vient du blanc sur blanc chaud, pas
  d'une bordure appuyée.
- **Aucune** grande surface ivoire. L'ivoire apparaît sur des blocs de quelques
  centaines de pixels carrés : `.surface-ivory` (alias historique
  `.bg-gradient-primary-soft`) est réservé aux totaux de facture, à la
  tarification d'une réservation et au prix journalier d'un véhicule.
- Le fond n'est jamais un blanc pur : `#fafaf8` garde une chaleur imperceptible.

---

## 2. Le rouge, rare et précieux

`--brand: #b5122b` (hover `#9c0f24`, deep `#7e0b1d`) — la signature AHMED RED CARS :
un bordeaux profond et sobre, jamais un rouge vif ou orangé. Les fonds rouges
très légers (`--primary-soft`) sont un `color-mix()` de cette même teinte avec
la surface, jamais une couleur indépendante.

### Tokens canoniques

Une couleur n'est définie qu'à **un seul endroit** : `src/app/globals.css`
(`:root` pour le thème clair, `.dark` pour le thème sombre). Le vocabulaire
officiel exposé à Tailwind est :

`primary`, `primary-hover`, `primary-soft`, `success`, `success-soft`,
`warning`, `warning-soft`, `danger`, `danger-soft`, `info`, `info-soft`,
`neutral`, `neutral-soft`, `background`, `surface`, `surface-raised`,
`border`, `text`, `text-secondary`, `text-muted`.

Les noms historiques (`brand`, `destructive`, `*-tint`, `ink*`, `paper*`)
restent des alias de ces mêmes valeurs. Voir `docs/COLOR-AUDIT.md`.

Autorisé : boutons principaux (variante par défaut = rouge), item de navigation
actif (icône + texte rouges sur fond rouge très pâle, liseré 3 px), badge de
compteur, bouton d'action flottant mobile (« + »), logo. Jamais en grand aplat.

Interdit : titres, texte courant, bordures structurelles, fonds de page, barres
de données décoratives.

Les **états** de danger n'utilisent pas le token de marque mais le token
sémantique `--destructive` (même teinte `#c8101e`, rôle différent) : la marque
reste la marque, l'état reste un état.

---

## 2bis. Navigation — panneau clair, jamais sombre

La navigation (sidebar desktop, barre basse mobile) est un **panneau clair** :
blanc chaud `--sidebar`, séparé du contenu par un cheveu `--sidebar-border`.
Aucune grande surface sombre dans l'interface claire.

- Item inactif : icône et texte gris graphite (`--sidebar-foreground`), poids 500.
- Item actif : icône **rouge** + texte **rouge** poids 600 sur fond rouge très
  pâle (`bg-brand/[0.07]`) + liseré rouge 3 px — le seul marqueur de position.
- Libellés de groupe : `.h-eyebrow`, discrets, jamais colorés.
- Bandeau TVA : contexte réglementaire neutre (fond `--sidebar-accent`),
  icône grise — ce n'est pas une alerte.
- Mobile : barre claire `bg-card/95`, item actif rouge, « + » central rouge.

---

## 3. Typographie

Une famille unique — **Plus Jakarta Sans** (variable) — plus **JetBrains Mono** pour les
chiffres tabulaires (plaques, références, prix, TVA).

| Niveau | Token | Valeur | Usage |
|---|---|---|---|
| 1 | `--ink` | `#171717` | h1, chiffres clés, texte principal |
| 2 | `--ink-soft` | `#202020` | sous-titres, libellés forts |
| 3 | `--ink-mute` | `#404040` | paragraphes, `label` |
| 4 | `--muted-foreground` | `#6b7280` | descriptions, méta, axes de graphiques |

Jamais de noir absolu (`#000`) dans le texte. Les niveaux 3 et 4 restent au
dessus de 4.5:1 sur blanc et sur blanc chaud.

---

## 4. Couleurs sémantiques (états)

Cinq rôles, pas douze teintes. Les badges suivent **toujours** la même recette :
fond très pâle de la couleur + texte soutenu — jamais un bloc saturé avec du
texte blanc.

Mapping unique (`StatusBadge` — pastille + texte, jamais la couleur seule) :

| Rôle | Texte (clair) | Fond teinté (clair) | Fond teinté (sombre) | Statuts |
|---|---|---|---|---|
| Vert | `--success: #15803d` | `--success-tint: #e8f5ec` | couleur 15 % sur carte | Confirmée, Payée, Contrat signé, Disponible, KYC vérifié |
| Bleu | `--info: #1d4ed8` | `--info-tint: #e8effd` | idem | En cours, Loué |
| Orange | `--warning: #b45309` | `--warning-tint: #fdf1dc` | idem | En attente, Signature attendue, KYC en attente, Retour imminent |
| Rouge | `--destructive: #b42318` | `--destructive-tint: #fdecea` | idem | Impayée, En retard, Blacklisté, Maintenance en retard |
| Gris | `--neutral-status: #5c626c` | `--neutral-tint: #eef0f2` | idem | Terminée, Annulée |

Accents d'icônes complémentaires : `--teal: #0f766e` (paiements) et
`--violet: #6d28d9` (administratif) avec leurs fonds teinté.

Règle « 2 badges max » : par ligne, un badge de statut principal + un
indicateur ; les autres indicateurs (nouveau, signature, paiement) deviennent
de petites icônes colorées avec `aria-label` (`IndicatorIcon`).

Hiérarchie d'urgence (`urgencyClass`) : **rouge** = en retard ou sous 7 jours,
**ambre** = sous 30 jours, **vert** = au-delà. Les tons sont portés par les
classes `.tone-*` (fond pâle + texte soutenu + filet) plutôt que par des
utilitaires bruts, pour un rendu identique partout.

Vert et ambre existent chacun en deux tons : la teinte **soutenue** pour le
texte et les badges (`#15803d`, `#b45309` — ≥ 4.5:1 sur fond pâle), la teinte
**lumineuse** pour les pastilles, barres et données (`#16a34a`, `#f59e0b`).
C'est ce qui permet d'avoir des couleurs vives dans les données sans jamais
sacrifier la lisibilité des libellés.

### 4.1 Hiérarchie de l'information — six niveaux de lecture

Chaque élément de l'interface appartient à un niveau ; taille + graisse +
couleur le rendent reconnaissable en un coup d'œil, sans lecture.

| Niveau | Rôle | Classe | Rendu |
|---|---|---|---|
| N1 | titre de page | `.h-title` | Plus Jakarta Sans display 26–28 · 800 · ink |
| N1b | sous-titre / contexte | `.h-subtitle` (+ `.h-subtitle-data` pour le chiffre) | 13 · 400 · muted |
| N2 | donnée principale (véhicule, client, raison, montant fort) | `.h-data-1` | 15 · 600 · ink |
| N3 | donnée secondaire | `.h-data-2` | 13 · 500 · ink-soft |
| N4 | contexte / métadonnée | `.h-meta` | 12 · 400 · muted |
| N5 | statut | `.status-chip .h-badge` + ton | 11 · 600 · couleur sémantique |
| N6 | référence / discret | `.h-ref`, `.plate-chip` | 11 · mono · muted |

Montants : `.h-amount-xl` (26) · `-lg` (18) · `-md` (15) · `-sm` (13), toujours
tabulaires et **plus forts que leur étiquette** (`.h-eyebrow`, petite capitale
discrète). Le TOTAL TTC domine ; le HT/TVA reste en `.h-ref`.

Règle des graisses : 700 = titre/montant fort · 600 = donnée · 500 = donnée
secondaire · 400 = contexte. Rien n'est « en gras par décoration ».

Exemple lu en 1 s : **Réparation embrayage** (N2) · Volkswagen Polo (N3) ·
`56789-E-1` (N6) · *En cours* (N5) · 04/09/2026 (N4) · *En retard* (N5 rouge).

---

## 5. Palette data (graphiques)

Six couleurs nettes, lumineuses et distinctes — **aucune** teinte terreuse
(pas de marron, d'olive, de vert forêt, de bleu marine, de gris quasi noir).

| Slot | Token | Clair | Sombre |
|---|---|---|---|
| 1 | `--chart-1` | `#2563eb` blue | `#60a5fa` |
| 2 | `--chart-2` | `#c8101e` red | `#f0525f` |
| 3 | `--chart-3` | `#16a34a` green | `#4ade80` |
| 4 | `--chart-4` | `#f59e0b` amber | `#fbbf24` |
| 5 | `--chart-5` | `#7c3aed` violet | `#a78bfa` |
| 6 | `--chart-6` | `#0891b2` cyan | `#22d3ee` |

**Flotte par catégorie** — la couleur est liée à la catégorie, pas à l'ordre
d'apparition (`getCategoryColor()` dans `src/lib/constants.ts`, insensible aux
accents et à la casse) :

| Catégorie | Couleur |
|---|---|
| Citadine | bleu `#2563eb` |
| Berline | rouge `#c8101e` |
| SUV | vert `#16a34a` |
| Premium | violet `#7c3aed` |
| Économique | cyan `#0891b2` |
| Utilitaire | ambre `#f59e0b` |

Une catégorie inconnue retombe sur `DATA_PALETTE` (rotation stable) — jamais sur
du gris ni sur du marron.

Autres séries : Revenu HT = bleu (`chart-1`), TVA collectée = violet
(`chart-5`), dépenses par type = une couleur de la palette par type
(carburant ambre, assurance bleu, entretien cyan, réparation rouge,
immatriculation violet, parking vert, péage graphite).

Règles de rendu : fond clair, grille en pointillés très discrets
(`strokeDasharray="2 4"`, opacité 0.5, pas de lignes verticales), axes sans
`axisLine` ni `tickLine`, textes d'axe en `--muted-foreground`, tooltip sur
`--popover` blanc avec cheveu neutre.

Les couleurs saturées n'apparaissent **que** dans les données : graphiques,
indicateurs, statuts, badges, légendes. Jamais en décoration de masse.

---

## 6. Lignes, ombres, profondeur

- Bordures : 1 px partout (`--border: #e2e4e8`, contrôles `--input: #c8ccd3`).
  Elles séparent sans dessiner de boîtes.
- Ombres : **quasi nulles** — les cartes n'en ont plus aucune ; la profondeur
  vient du fond neutre sous carte blanche, pas de l'ombre.
- Aucun dégradé décoratif. `.surface-ivory` (alias `.bg-gradient-primary-soft`)
  est un neutre teinté plat réservé aux blocs financiers.
- Rayons : `12px` éléments (boutons, champs, tuiles) · `16px` cartes
  (`--radius` / `--radius-xl`).

---

## 7. Thème sombre

Graphite **neutre**, jamais noir absolu : `#0a0b0d` (fond), `#14161a`
(cartes), `#1c1f24` (neutres), `#272b32` (bordures), texte `#f3f4f6`,
secondaire `#9ba1ab`. Les couleurs sémantiques sont éclaircies (ex.
success `#4ade80`) et leurs fonds teintés deviennent **la couleur à 15 %
d'opacité sur la carte** (`color-mix`).
Tous les tokens sont des variables CSS : une classe `.dark` change, toute
l'interface bascule.

---

## 8. Accessibilité & confort

- Focus ring rouge visible partout (bordure + ring 2px + offset).
- Les couleurs d'état ne sont utilisées en texte que sur fond pâle, avec un
  contraste ≥ 4.5:1 mesuré : `#15803d`/`#f0fdf4` = 4.79, `#b45309`/`#fffbeb`
  = 4.84, `#2563eb`/`#eff6ff` = 4.75, `#c8101e`/`#fdecec` = 5.18,
  `#7c6440`/`#f6f1e6` = 4.97. Blanc sur le CTA rouge = 5.92, blanc sur le
  bouton vert `#15803d` = 5.02.
- Le texte secondaire `#6b7280` tient 4.83:1 sur blanc et 4.51:1 sur `--muted`
  (`#f7f7f6`) — d'où la valeur très légèrement éclaircie de `--muted`.
- Les statuts ne reposent jamais sur la couleur seule (icône + libellé).
- Tailles tactiles conservées (h-9/h-10, 44 px sur mobile).
- Aucune teinte terreuse, aucun fond sombre inutile, aucune saturation massive :
  l'interface reste confortable sur une journée de travail.

---

## 9. Fichiers structurants

| Fichier | Rôle |
|---|---|
| `src/app/globals.css` | tokens (`@theme`), thèmes clair/sombre, typographie, utilitaires |
| `src/lib/constants.ts` | statuts sémantiques, `CATEGORY_COLORS` / `getCategoryColor()`, vignettes |
| `src/lib/format.ts` | `urgencyClass()` — hiérarchie d'urgence |
| `src/components/ui/*` | primitives (button, card, badge, input, dialog, …) |
| `src/components/views/*` | vues métier (dashboard, flotte, réservations, …) |

Le site public (`site-public/`) est une surface distincte (vitrine, réservation,
portail de signature) avec son propre rythme papier/ivoire : il n'est pas
concerné par ce système, qui couvre l'application de gestion.
