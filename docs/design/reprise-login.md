# Revue /login — refonte mise en page & style (contenu inchangé)

> Grille de revue : skill **impeccable** (pbakaus/impeccable, Apache-2.0) —
> commandes `critique` (hiérarchie, clarté) et `audit` (a11y, responsive,
> zones tactiles) utilisées comme référentiel, **sans copie de code**.
> `/impeccable clarify` volontairement non exécutée : les textes ne changent pas.

- **Méthode** : revue design sur captures réelles + sondes déterministes
  (contrastes WCAG calculés au pixel, mesures de cibles tactiles, overflow).
- **Périmètre** : `src/app/login/page.tsx` + bloc `.login-*` de
  `src/app/globals.css` + script de vérification. Aucun fichier d'auth,
  d'API, de middleware ou de session touché.
- **Preuves** : `captures/reprise-login/` (avant/après 375, 414, 300, 320,
  1536 px, clair + sombre, état d'erreur, JSON d'audit, JSON fonctionnel).

## Scores

| Grille | Avant | Après |
|---|---|---|
| Heuristiques (critique, hors « aide » n/a) | ≈ 27/36 — Bon, lacunes | 33/36 — Excellent |
| Audit technique (5 dimensions) | 15/20 | 19/20 |

## Problèmes relevés → corrections (par gravité)

| # | Gravité | Problème (preuve) | Correction |
|---|---|---|---|
| C1 | P1 a11y | « Accès sécurisé » : 10 px à 3,6:1 — gris sur aplat teinté (`avant-audit.json`) | 12 px, `--text-subtitle` (#475569, 7,6:1) sur fond carte **uni** — plus aucun texte gris sur fond coloré |
| C2 | P1 sémantique | Erreur « Identifiants invalides » rendue **en bleu de marque** (interdit par DESIGN-SYSTEM §2) | Famille **danger** : bordures `--danger-text` #B91C1C (5,9:1), message 13 px |
| C3 | P1 responsive | À 375 px, « LOCATION AUTOMOBILE · MAROC » passe **sous** les boutons AR/thème | Lockup contractible (`min-width:0` + plafond dans `.login-mobile-brand`), ellipse |
| C4 | P1 lisibilité | Avertissement d'accès 11 px, signature 10 px (< plancher système 13 px) | 13 px (niveau sous-titre) et 12 px (signature secondaire) |
| C5 | P1 lisibilité | Libellés de champs 12 px | 13 px |
| C6 | P1 | `autocomplete="username"` ≠ consigne | `autocomplete="email"` (inputMode inchangé) |
| C7 | P1 | Champs 15 px desktop (16 px seulement via hack `@media ≤639px`) | **16 px partout**, suppression du hack |
| C8 | P2 | Placeholder ≈ 3,1:1 (faint à 68 %) | faint plein #5B6678 → 5,8:1 |
| C9 | P2 | Eyebrows 10 px, « AR » 11 px | 12 px ; eyebrow du formulaire en `--brand-text` #1D4ED8 (règle aplats/textes) |
| C10 | P2 | Rythme vertical irrégulier, marge négative sur « Se souvenir de moi » | `gap: 1.25rem` régulier, marge négative supprimée |
| C11 | P3 | Pastille verte #15be53 ≈ 2,1:1 (< 3:1 non-texte) | `--success-text` #047857 (≥ 3:1, WCAG 1.4.11) |

Finitions de hiérarchie (design director) : texte d'aide 13,5 → 14 px ;
libellé du CTA 13 → 15 px avec interlettrage maîtrisé (l'action pèse sur le
champ) ; coquilles de champs 52 px et paddings latéraux équilibrés (le champ
mot de passe réserve la zone du bouton œil via `:has()`) ; réserve d'erreur
réduite au repos (plus de « trou » sous le mot de passe) ; bandeau « Accès
sécurisé » compacté (44 px) et bouton œil élargi à 48×44.

## Ce qui était déjà correct (conservé)

Libellés au-dessus des champs ✓ · bouton œil 48×44 avec `aria-label`
dynamique + `aria-pressed` ✓ · `role="alert"`/`aria-live` ✓ · focus 3 px ✓ ·
`prefers-reduced-motion` ✓ · autofill corrigé ✓ · CTA pleine largeur ✓ ·
RTL (fr/ar) ✓ · zéro débordement horizontal ✓.

## Vérifications exécutées

- **Parcours** (`scripts/visual-tests/login-flows.mjs`,
  `captures/reprise-login/verification-fonctionnelle.json`) :
  1. **Champs vides** → blocage natif `required`, 0 appel API ;
  2. **Mauvais mot de passe** → « Identifiants invalides » en rouge danger
     (rgb(185,28,28)), `aria-invalid` sur les deux champs ;
  3. **Bon mot de passe** → bouton « Connexion… », puis `router.push("/")`
     (détour `?from=%2F` = middleware + cookie stub, comportement auth réel inchangé) ;
  4. **API réelle sans base** → message 503 propre affiché ;
  5. Bouton œil : libellé accessible « Afficher/Masquer le mot de passe », `type` bascule.
- **Intégrité des textes** : 14/14 libellés imposés retrouvés **mot pour mot**
  (FR et AR), placeholder conservé.
- **Audit après** (`apres-audit.json`) : **0 texte < 4,5:1** (le « RED » du
  logotype sur photo est exempt WCAG 1.4.3), **0 cible < 44 px**,
  **0 débordement horizontal** sur 375/414/300/320/1536 px, clair + sombre.
- `tests/color-system.test.ts` : 18/18 ✅ · ESLint : ✅

## Fichiers modifiés

| Fichier | Nature |
|---|---|
| `src/app/globals.css` | Bloc `.login-*` : tokens `--login-card-subtle`, tailles, contrastes, espacements, état d'erreur danger |
| `src/app/login/page.tsx` | Une ligne : `autoComplete="email"` |
| `scripts/visual-tests/login-review.mjs` | Outil de capture + sonde d'audit (10 vues) |
| `scripts/visual-tests/login-flows.mjs` | Parcours fonctionnels + contrôle des textes |
| `scripts/visual-tests/login-shot-error.mjs` | Capture de l'état d'erreur |
| `captures/reprise-login/` | Preuves avant/après + JSON |

## Reste à faire (hors périmètre sandbox)

- Test manuel Chrome Android physique (l'émulation couvre layout, tailles,
  contrastes ; le clavier natif et le remplissage du gestionnaire de mots de
  passe restent à valider sur appareil).
- Le « bon mot de passe » de bout en bout nécessite une base : vérifié par
  stub du contrat API exact (`{email, password}` → `{ok, user, token}`) —
  le gestionnaire (`/api/auth/login`) n'a **pas** été modifié.
