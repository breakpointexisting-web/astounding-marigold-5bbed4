# Skills Register — Refonte Dashboard AHMED RED CARS

| Skill | Source | Purpose | Applicable | Reason | Phase(s) |
| --- | --- | --- | --- | --- | --- |
| *(Aucune skill installée)* | `.claude/skills/`, `~/.claude/skills/` | Découverte effectuée en Phase 0 | Non | Aucun répertoire `.claude/skills/` ou `~/.claude/skills/` n'est présent dans cet environnement sandbox. | Phase 0 |

## Outils natifs utilisés directement (Step 6)

Conformément à l'étape 6 du protocole (*No skill available?*), les outils natifs disponibles sont mobilisés directement tout au long des phases :

- **Exploration & analyse du code** (`read_file`, `bash`) : inspection complète des composants `src/components/cockpit/*`, `src/components/views/dashboard-view.tsx`, des tokens CSS (`src/app/tokens.css`, `src/app/globals.css`, `src/app/dispatch.css`, `src/app/midnight-showroom.css`, `src/app/signature-surfaces.css`).
- **Serveur live** (`start_process`, `get_process_output`) : serveur Next.js 16 en temps réel sur `0.0.0.0:3000` (`/demo` et `/cockpit`) avec aperçu live.
- **Validation automatisée** (`bash`) : `vitest run`, `eslint`, `tsc --noEmit`, vérifications de contraste et de responsive.
