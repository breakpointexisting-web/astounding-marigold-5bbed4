# Skills Register — Refonte Dashboard AHMED RED CARS (Round 4)

| Skill | Source | Purpose | Applicable | Reason | Phase(s) |
| --- | --- | --- | --- | --- | --- |
| *(Aucune skill installée)* | `.claude/skills/`, `~/.claude/skills/` | Re-vérification Round 4 | Non | Aucun répertoire `.claude/skills/` ou `~/.claude/skills/` n'est présent dans cet environnement sandbox. | Phase 0 & Round 4 |

## Outils natifs mobilisés directement (Step 6)

- **Inspection du code & audit** (`read_file`, `bash`) : diagnostic des défauts structurels (glued legend `Louée321 %`, titres d'actions dupliqués, logique horaire du journal, slider de graphique, tracking négatif des titres).
- **Serveur live** (`start_process`, `bash`) : vérification en direct sur Next.js 16 (`0.0.0.0:3000/demo` et `/cockpit`).
- **Validation automatisée** (`bash`) : `eslint`, `vitest run` (incluant tests unitaires sur les cas limites Round 4).
