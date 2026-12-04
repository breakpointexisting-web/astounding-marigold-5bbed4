# Baseline Technique — Phase 0

- **Date** : 2026-12-04
- **Branche de travail** : `arena/cfbad9c7-astounding-marigold-5bbed4` (issue de `main` @ `daf63c313b752c74f62152c462ed54545ae39875` — branche dédiée gérée par la session Arena, jamais sur `main`).
- **Serveur de développement** : Next.js 16.3.4 (Turbopack) sur `http://0.0.0.0:3000` — `/demo` (HTTP 200) et `/cockpit` (HTTP 200).

## Résultats Baseline

| Contrôle | Statut | Détails |
| --- | --- | --- |
| `npm test` (`vitest run`) | 22/26 fichiers OK (498/509 tests OK, 11 échecs préexistants) | Échecs préexistants dans 4 fichiers (dont `tests/mobile-design-system.test.ts` sur des tokens CSS). |
| `npm run lint` (`eslint .`) | 1 erreur préexistante, 0 warning | `src/components/views/maintenance-view.tsx:828` (`react-hooks/set-state-in-effect`). |
| `npx tsc --noEmit` | Erreurs liées à Prisma uniquement | `prisma generate` bloqué hors-ligne (`binaries.prisma.sh` non autorisé par le pare-feu sandbox), entraînant des types `@prisma/client` manquants dans les routes API et `scripts/seed.ts`. |
| Captures navigateur headless | Non disponible localement | Aucun binaire Chromium/Chrome présent dans le sandbox et téléchargement externe bloqué ; l'application est vérifiée en direct via le serveur Next.js live (`0.0.0.0:3000`). |
