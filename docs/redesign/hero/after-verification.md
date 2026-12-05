# Vérification — Hero Graphite Showroom & première KPI

- **Branche** : `feat/card-design-system-monolith`
- **Périmètre** : `.rb-hero` / `DispatchHero` et `.rb-instrument[data-metric="critical"]` (« Dossiers critiques »), plus l'import CSS ciblé du layout.
- **Avant** : audit enregistré dans `before-audit.md`; registre skills avant modifications commité (`e07da9f`).
- **État de la branche après la passe UI** : `cda71f2` ; les mises à jour documentaires de cette vérification suivent ce commit.

## Résultat de la passe

- Le bandeau utilise une surface graphite neutre, avec liseré et highlight internes, grain de 2,8 %, spotlight blanc doux, fondu de bord et ombres de contact/reflet pour l'image.
- Le composant conserve le chemin existant `/studio/tucson.webp`, ne contient plus les deux pastilles de télémétrie, présente l'agence et la date issues du snapshot, puis une situation provenant de `statusLine(snapshot, lang)` et la salutation sur une ligne séparée.
- L'accès « Priorités critiques » est rendu uniquement quand le snapshot contient au moins un dossier de sévérité `critical`; le statut est annoncé comme `role="status"`.
- La navigation garde les accès existants et est visuellement réduite à des libellés séparés par des hairlines; les flèches décoratives sont masquées. Sur mobile, la liste défile horizontalement et les cibles/CTA/actualisation atteignent 44 px.
- La première KPI garde le fond et l'élévation des cartes sœurs; icône, valeur et pied n'emploient la couleur danger que lorsque `data-tone="danger"` est effectivement présent.
- Le filet supérieur et le lavis carmin historiques du héro sont neutralisés par les règles du nouveau fichier chargé en dernier. Les déclarations historiques demeurent dans les feuilles existantes; la surcharge ne cible que `.rb-hero` et la première KPI.

## Vérifications réellement effectuées

| Contrôle | Résultat |
| --- | --- |
| Analyse de syntaxe CSS (`tinycss2`) | 0 erreur sur la feuille Graphite Showroom |
| Analyse/transpilation TypeScript de `dispatch-hero.tsx` | 0 diagnostic |
| Contrats statiques ciblés | Passés : couleurs de surface, pseudo-élément, pseudo-grain, spotlight, RTL sans miroir, présence de l'image source dans le code, état critique conditionnel, contrôles mobiles, focus et motion réduite |
| Contraste calculé sur les paires testées | Passé, minimum 5,26:1 |
| Build Next.js, ESLint complet, `tsc --noEmit`, Vitest | Non exécutés : dépôt complet et dépendances absents du sandbox hors-ligne ; voir `docs/redesign/baseline.md` et `skills-register.md` |
| Captures navigateur des tailles 1440×900, 1366×768, 390 px, RTL, gros plan | Non produites : aucun Chromium/Chrome disponible et le WebP local reçu est illisible. Aucune maquette ou capture de substitution n'est présentée comme un rendu réel. |

## État de la PR

La PR #667 a été fusionnée le 5 décembre 2026 à 01:48 UTC avec l'ancien HEAD `9c6282a`. Cette passe a ensuite ajouté des commits à la branche source, notamment le commit UI `cda71f2`; ces changements postérieurs ne font pas partie du merge déjà réalisé. Aucun nouveau pull request n'a été créé sans demande explicite.
