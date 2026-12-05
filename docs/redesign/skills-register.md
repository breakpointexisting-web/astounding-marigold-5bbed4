# Skills Register — Refonte Dashboard AHMED RED CARS

| Skill | Source | Purpose | Applicable | Reason | Phase(s) |
| --- | --- | --- | --- | --- | --- |
| *(Aucune skill design/frontend, a11y ou navigateur)* | `.claude/skills/`, `~/.claude/skills/`, dépôt GitHub (`SKILL.md`) | Découverte effectuée en Phase 0 puis re-vérifiée avant la passe Hero & 1re carte KPI | Non | Aucun fichier `SKILL.md` dédié au design frontend, à l'accessibilité ou aux tests navigateur n'est présent dans le dépôt ni dans l'environnement sandbox (`/home/user/skills/` ne contient que `docx`, `pdf`, `platform-help`, `pptx`, `skill-creator`, `use-case-helper`, `xlsx`). | Phase 0, Passe Hero Showroom |

## Outils natifs utilisés directement (Step 6)

Conformément à l'étape 6 du protocole (*No skill available?*), les outils natifs disponibles sont mobilisés directement :

- **Exploration & analyse du code** : inspection complète de `src/components/cockpit/dispatch-hero.tsx`, `src/components/cockpit/cockpit-dashboard.tsx`, `src/app/rebirth-dashboard.css`, `src/app/cards-dashboard.css`, `src/app/cards.css`, `src/app/tokens.css`, `src/app/typography.css`, `src/app/midnight-showroom.css`, `src/app/signature-surfaces.css` et `tests/color-system.test.ts`.
- **Contrôles statiques, contraste & garde-fous** : vérification algorithmique WCAG AA (≥ 4,5:1) sur toutes les paires texte/fond (Signature Light, Midnight Showroom / Dark, sur dégradé et zone véhicule), vérification des expressions régulières de `tests/color-system.test.ts` (hexadécimaux interdits, classes froides Tailwind, `backdrop-filter`), validation syntaxique TypeScript/TSX et CSS.
- **Vérification visuelle avant/après** : rendus HTML/CSS fidèles à partir des feuilles de style réelles (WeasyPrint + `pdftoppm`) aux points de rupture `1440×900`, `1366×768`, `390px`, `320px`, arabe RTL et gros plan du bandeau (sans Chromium headless disponible dans ce sandbox hors-ligne, conformément à `docs/redesign/baseline.md`).
