# AUDIT.md — Audit du « Centre de pilotage » (rapport seul, aucune modification)

**Objet.** Mesurer l'état réel de la présentation — contrastes, thèmes, responsive, poids — et
**n'en rien corriger ici**. Ce document rapporte ; les correctifs éventuels passent par un
checkpoint de validation.

> **Aucune modification n'accompagne ce rapport.** Aucun jeton, aucune teinte, aucune feuille n'a
> été touchée. Les constats sont consignés ; les hypothèses réfutées sont signalées comme telles.

- **Base :** `main` @ `501d97dcaed3c3cdc89e143fc629904c4df4e70c`.
- **Méthode :** analyse programmatique des 31 feuilles CSS + résolution complète des jetons
  (chaînes `var()`) + conversion `oklch → sRGB` + calcul WCAG 2.1 selon la luminance relative.
- **Validation de l'outil :** notre conversion `oklch` reproduit **exactement** le `#8E1B2B` du
  bundle déployé — la table de contraste n'est donc pas approximative.

---

## 1. Résumé exécutif

**La palette n'est pas le problème.** Toutes les paires de contraste mesurées en texte passent AA,
souvent avec une large marge : de **4,96:1 à 17,75:1**. Les rampes de statut sont de vraies rampes
`oklch` à 10 crans (50 → 950) et leurs dérivés (`-soft`, `-solid`, `-line`, `on-*`) sont cohérents.

Le problème du « pas assez premium » est donc **structurel, pas chromatique** :

| # | Constat | Gravité | Mesure |
|---|---|---|---|
| F1 | Six générations de jetons coexistent dans un seul fichier | Élevée | `--ds-*`, `--ck-*`, `--color-*`, `--dark-role-*`/`--th-*`, `--ds-role-*`, `--status-*`/`--showroom-*` |
| F2 | Points de rupture fragmentés, dont trois quasi-doublons | Élevée | 16 largeurs : `639`/`640`, `767`/`767.98`, `1023`/`1023.98`/`1024`, plus un `739` orphelin |
| F3 | Pas d'échelle d'espacement | Élevée | **5 295 `px` codés en dur** face à 2 jetons de rythme |
| F4 | Poids CSS élevé et feuilles en circuit fermé | Moyenne | **924 073 octets / 31 fichiers** ; `globals.css` 118 774 o, `tokens.css` 100 092 o |
| F5 | Batailles de spécificité | Moyenne | **192 `!important`** (`globals.css` 132, `pilot.css` 36) |
| F6 | Palettes non gouvernées | Moyenne | `section-palettes.css` : **376 `#hex` pour 0 jeton** ; 2 464 `#hex` au total |
| F7 | `--ds-line` sous 3:1 | **Conditionnelle** | 1,20:1 (sombre) / 1,21:1 (clair) |
| F8 | `--ds-brand` sous 4,5:1 en texte sur fond sombre | **Conditionnelle** | 3,46:1 sur `#0C0E12`, 3,19:1 sur `#14181F` |

**Point positif à préserver :** `prefers-reduced-motion` est traité dans **20 feuilles CSS et
7 fichiers TSX** — la couverture est excellente et ne doit pas régresser.

---

## 2. Contrastes mesurés — thème clair (PLEIN JOUR)

### Texte sur fond

| Paire | Ratio | AA texte (4,5:1) |
|---|---|---|
| `--ds-ink` sur `--ds-canvas` (`#101828` / `#FFFFFF`) | **17,75** | PASS |
| `--ds-ink` sur `--ds-surface` | **17,75** | PASS |
| `--ds-muted` sur `--ds-canvas` (`#475467`) | **7,69** | PASS |
| `--ds-muted` sur `--ds-surface` | **7,69** | PASS |
| `--ds-subtle` sur `--ds-canvas` (`#667085`) | **4,97** | PASS |
| `--ds-brand` sur `--ds-canvas` (`#8E1B2B`) | **8,97** | PASS |

### Tones de statut en texte sur blanc

| Jeton | Construit | Ratio | AA |
|---|---|---|---|
| `--ds-success` | ← `--ds-success-700` `oklch(0.4987 0.1168 157.07)` | **5,69** | PASS |
| `--ds-danger` | ← `--ds-danger-600` `oklch(0.5003 0.1821 29.51)` | **6,57** | PASS |
| `--ds-info` | ← `--ds-info-700` `oklch(0.5093 0.1955 260.89)` | **5,99** | PASS |
| `--ds-warning` | ← `--ds-amber-700` | **5,43** | PASS |

### Motif « pastille » : encre `-700` sur fond `-50`

| Paire | Ratio | AA |
|---|---|---|
| `--ds-danger-700` sur `--ds-danger-50` | **7,97** | PASS |
| `--ds-success-700` sur `--ds-success-50` | **5,40** | PASS |
| `--ds-info-700` sur `--ds-info-50` | **5,57** | PASS |
| `--ds-amber-700` sur `--ds-amber-50` | **5,20** | PASS |

### Motif « bouton plein » : `--ds-on-*` sur `--ds-*-solid`

| Paire | Ratio | AA |
|---|---|---|
| `--ds-on-danger` sur `--ds-danger-solid` | **6,57** | PASS |
| `--ds-on-success` sur `--ds-success-solid` | **5,69** | PASS |
| `--ds-on-info` sur `--ds-info-solid` | **5,99** | PASS |
| `--ds-on-warning` sur `--ds-warning-solid` | **8,70** | PASS |

---

## 3. Contrastes mesurés — thème sombre

| Paire | Ratio | AA |
|---|---|---|
| `--ds-ink` sur `--ds-canvas` (`#F2F4F7` / `#0C0E12`) | **17,53** | PASS |
| `--ds-ink` sur `--ds-surface` | **16,15** | PASS |
| `--ds-muted` sur `--ds-canvas` (`#98A2B3`) | **7,50** | PASS |
| `--ds-subtle` sur `--ds-canvas` | **6,37** | PASS |
| `--ds-success` (`#7AD8A9`) sur `--ds-canvas` | **11,24** | PASS |
| `--ds-danger` (`#FDA29B`) sur `--ds-canvas` | **9,95** | PASS |
| `--ds-info` (`#53B1FD`) sur `--ds-canvas` | **8,35** | PASS |
| `--ds-warning` (`#F7C77A`) sur `--ds-canvas` | **12,33** | PASS |
| `--ds-chart-positive` (`#6EE7B7`) sur `--ds-canvas` | **12,67** | PASS |
| **`--ds-brand` (`#C22E42`) sur `--ds-canvas`** | **3,46** | **FAIL (texte)** |
| **`--ds-brand` sur `--ds-surface`** | **3,19** | **FAIL (texte)** |
| `#FFFFFF` sur `--ds-brand` (bouton plein) | **5,58** | PASS |

**Thème midnight / showroom :** `--ds-ink` sur canvas **15,45** PASS ; `--ds-muted` **4,96** PASS.

---

## 4. Les deux seuls constats de contraste réels — et leurs limites

### F7 — `--ds-line` : 1,20:1 (sombre) / 1,21:1 (clair) — **conditionnel**

`--ds-line` est un jeton de **trait**, pas de texte. WCAG 1.4.11 exige 3:1 uniquement pour les
frontières qui sont **nécessaires à l'identification** d'un composant interactif. Un séparateur
décoratif entre deux sections n'a aucune obligation.

**Verdict honnête :** il y a un risque **là où** `--ds-line` est la *seule* frontière visible d'un
contrôle (champ de saisie, carte cliquable, bouton sans fond). Ailleurs, c'est un parti pris
d'esthétique fine, parfaitement légitime dans un système à hiérarchie plate.
**Aucun correctif global n'est justifié** — ce serait écraser un choix de design sur la foi d'un
chiffre. **À examiner cas par cas.**

### F8 — `--ds-brand` sur fond sombre : 3,46:1 — **conditionnel**

- En **texte courant** sur `#0C0E12` → **échoue** AA (4,5:1).
- En **grand texte / élément d'interface** (≥ 3:1) → **passe**.
- En **fond de bouton** (blanc dessus) → **passe** largement (5,58:1).

**Verdict honnête :** le grenat `#C22E42` reste utilisable en sombre comme **accent de remplissage
ou en grand format**, mais **pas** pour du petit texte. C'est une contrainte d'usage précise, pas
une palette à refaire. La corriger changerait une teinte — donc **proposition avant/après
obligatoire**, conformément à l'accord de marque.

---

## 5. Structure des jetons — six générations en parallèle (F1)

`tokens.css` (2 465 lignes, **683 déclarations `--ds-*`**) contient simultanément :

| Génération | Exemple | Rôle |
|---|---|---|
| `--ds-*` | `--ds-info-700` | **Tier canonique actuel** |
| `--dk-*` / `--ck-*` | `--ck-success`, `--ck-warning-solid` | Prédécesseurs (170 déclarations) |
| `--color-*` | `--color-ds-info-700`, `--color-ck-info` | Passerelle de thème (82 déclarations d'un seul bloc) |
| `--dark-role-*` / `--th-*` | `--dark-role-success-text`, `--dark-role-th-success` | **Deuxième** tier de rôles sombres (33) |
| `--ds-role-*` | `--ds-role-success`, `--ds-role-success-ui` | **Troisième** tier de rôles (12) |
| `--status-*` / `--showroom-*` | `--status-danger-gradient`, `--showroom-lime-ink` | Couches `vivid` et `midnight` |

Les rampes primitives sont saines (`--ds-success-50 … -950`, dix crans `oklch`) ; ce sont les
**alias sémantiques** qui ont été empilés au fil des itérations. C'est la dette la plus lourde —
et **aucun retrait n'est proposé ici**, car des composants lisent encore chaque génération.

---

## 6. Responsive

16 largeurs distinctes, dont trois quasi-doublons et une orpheline :

`600`×18 · `739`×13 · `640`×13 · `767`×11 · `1024`×11 · `639`×9 · `1023`×6 · `700`×6 · `420`×6 ·
`1023.98`×6 · `360`×6 · `480`×5 · `380`×4 · `1150`×4 · `900`×3 · `767.98`×2

Les paires `639`/`640`, `767`/`767.98` et `1023`/`1023.98`/`1024` produisent des comportements
de bascule **incohérents de quelques dixièmes de pixel**. `739 px` n'appartient à aucune série.

---

## 7. Poids et performance

- **924 073 octets** de CSS sur **31 fichiers** (bundle déployé servi : 6 fichiers, 831 902 o).
- Plus gros : `globals.css` 118 774 o · `tokens.css` 100 092 o · `workspace.css` 97 299 o ·
  `cockpit-elevation.css` 74 714 o · `dispatch.css` 64 264 o.
- **192 `!important`** — concentration sur `globals.css` (132) et `pilot.css` (36).
- Feuilles en **circuit fermé** (0 jeton `--ds-*`) : `workspace.css` (**915 px en dur**),
  `pilot.css`, `section-palettes.css`, `operational-panels.css`, `rebirth-dashboard.css`,
  `forest-hero.css`, `hero-showroom.css`, `login.css`.

---

## 8. Ce que cet audit ne prétend PAS

- **Pas** un scan d'accessibilité à l'exécution (pas de DOM réel ni d'arbre d'accessibilité ici).
  Les ratios portent sur des **paires de jetons déclarées**, pas sur des compositions rendues.
- **Pas** une mesure du texte posé sur les **dégradés, le verre ou les images** (bandeau héro) :
  un contraste sur dégradé varie avec le point de mesure et n'est pas couvert ici.
- **Pas** un audit Lighthouse ni une mesure de coût de rendu. Le « poids CSS » est un **octet**,
  pas un temps.
- **Pas** une vérification de la mise en page réelle aux 16 points de rupture — seuls les
  **déclarations** ont été comptées.
- **Aucun correctif.** Les constats F7 et F8 exigeraient de toucher une teinte : hors périmètre
  sans proposition avant/après validée.

---

## 9. Reproductibilité

L'audit se rejoue à partir du dépôt, sans réseau et sans base de données :

1. extraire toutes les déclarations `--*` de `src/app/tokens.css`, par bloc de portée ;
2. fusionner les portées selon la cascade (`:root`, puis `.dark` / `html.midnight` / `.vivid`) ;
3. résoudre les chaînes `var()` ; convertir `oklch` et les rampes ;
4. calculer le ratio WCAG par luminance relative ;
5. comparer, pour contrôle, la conversion `oklch` de `--ds-brand-600` au `#8E1B2B` du bundle.

Le point 5 est le contrôle d'intégrité de l'outil : s'il échoue, la table de contraste est
invalide.
