# Outilage de vérification visuelle des fenêtres (modales)

Scripts Playwright utilisés pour diagnostiquer puis vérifier l'adaptation des
fenêtres de l'application (voir `captures/dialogues-avant/DIAGNOSTIC.md`).
Ils ciblent la page de démonstration hors base de données **`/demo`**
(`src/app/demo/page.tsx`, fetch stubbé sur `db/export/*.json`), ce qui permet
de reproduire sans PostgreSQL/Supabase.

## Prérequis

```bash
npm install                      # dépendances du projet
npm i --no-save playwright-core  # pilotage du navigateur
npx next dev -p 3000             # serveur de dev sur http://localhost:3000
```

Un Chromium headless est attendu à `/tmp/chromium` (binaire extrait par
`@sparticuz/chromium`). Adaptez `executablePath` dans les scripts pour pointer
vers un Chromium/Chrome local (`npx playwright install chromium`, etc.).
Selon la distribution, les bibliothèques NSS peuvent être nécessaires :

```bash
LD_LIBRARY_PATH=/path/vers/libnss node scripts/visual-tests/probe-dialogs.mjs …
```

## Scripts

| Script | Rôle |
|---|---|
| `shot.mjs <url> <png> <w> <h> <dpr>` | Capture d'écran générique d'une page. |
| `probe-dialogs.mjs <w> <h> <dpr> [scénarios…]` | Ouvre chaque fenêtre importante (sign, new-resa, resa-detail, inspection, invoice, new-vehicle, new-client) et **mesure dans le DOM** : largeur calculée, `scrollWidth` vs `clientWidth` (barre horizontale), position du canvas, débordements d'éléments, visibilité en-tête/pied. |
| `probe-sign.mjs <w> <h> <dpr> [png]` | Sonde détaillée de la fenêtre « Signatures du contrat » (canvas, pied, éléments hors fenêtre). |
| `probe-track.mjs` | Prouve la cause du débordement : `grid-template-columns` de la fenêtre, classes effectives, largeur de chaque enfant direct. |
| `probe-timeline.mjs <w> <h> <dpr>` | Chronologie du dimensionnement (dialog/canvas/footer) à l'ouverture — met en évidence le gel de l'attribut canvas. |
| `capture-dialogs.mjs <préfixe> <w> <h> <dpr> [scénarios…]` | Captures PNG des fenêtres pour relecture humaine. |

`dpr` simule l'échelle Windows / le zoom navigateur (ex. `1.25` = Windows 125 %,
`2` = zoom 200 % sur écran 100 %) ; réduisez le viewport CSS d'autant pour
reproduire l'effet du zoom sur les media queries (ex. zoom 150 % sur un écran
physique 1920 px → `<w> 1280 <h> 600 <dpr> 1.5`).

## Exemple

```bash
# Reproduction du cas signalé (Windows 125 %, largeur CSS 1536 px)
LD_LIBRARY_PATH=… node scripts/visual-tests/probe-dialogs.mjs 1536 900 1.25
# → champ "computedMaxW": "512px" (au lieu des 768px demandés) et
#   "horizScroll": true sur la fenêtre Signatures.
```
