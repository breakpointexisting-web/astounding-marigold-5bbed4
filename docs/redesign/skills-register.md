<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4dbae9d9ec5798bbfbb85b1d5f1bfc0914eb8fb151251cfdd5abecd1241e80c2 -->

# Skills Register — Refonte Dashboard AHMED RED CARS

## Passe « Nuit forêt et lime » — 6 décembre 2026

Cette passe dispose de Chromium, de dépendances locales et du cockpit de démonstration. Les limitations des passes historiques ci-dessous ne décrivent pas cette exécution.

| Guides relus dans les plugins disponibles localement | Contribution à cette passe |
| --- | --- |
| Product Design : index, audit, design-qa | Comparaison des mêmes thèmes, langues et largeurs ; inspection des images réelles, puis nouvelle capture après correction du contraste mobile et du dégagement de la voiture. |
| Build Web Apps : frontend-app-builder, react-best-practices | Composition de trois rangées sur ordinateur ; surfaces et couleurs concentrées dans les variables du composant ; conservation des frontières et callbacks existants. |
| Build Web Apps : frontend-testing-debugging ; Vercel : agent-browser, agent-browser-verify | Tests de navigation, de focus et de rafraîchissement dans Chromium de Preview via le wrapper autorisé, sans lancer un deuxième navigateur. |
| Accessibility and Inclusive Visualization | Libellés textuels et icônes en plus des couleurs ; nombres indépendants du sens d’écriture ; infobulle clavier, lecture de l’alerte sur écran tactile et mesures de contraste sur le rendu. |
| Cloudflare : web-perf | Comparaison du poids d’entrée en production et trace Chromium avec ralentissement CPU ×4. Le faisceau utilise une texture conique fixe qui tourne sous un masque. |

Aucun fichier Figma ni maquette distante n’a servi d’entrée. Les intégrations de génération de composants, les guides de conception iOS/Android et les procédures de création de sites ne sont pas intervenus : ce travail porte sur un seul composant web existant et sa rangée de KPI. Aucun paquet installé et aucune invocation headless de premium-dashboard.


<!-- /coderabbit-ai-generated:v1 -->


| Skill                                                        | Source                                                                                | Purpose                                                                                 | Applicable | Reason                                                                                                                                                                                                      | Phase(s)                     |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| *(Aucune skill design/frontend, a11y ou navigateur trouvée)* | Environnement sandbox (`/home/user/skills/`) et recherche de `SKILL.md` dans le dépôt | Découverte effectuée en Phase 0 puis revérifiée avant la passe Hero &amp; 1re carte KPI | Non        | Aucun skill design/frontend, accessibilité ou test navigateur n'est installé ou n'a été trouvé par la recherche disponible. Les outils natifs ont donc été utilisés directement, conformément au protocole. | Phase 0, Passe Hero Showroom |


## Outils natifs utilisés directement

- **Exploration du code** : inspection de `dispatch-hero.tsx`, `cockpit-dashboard.tsx`, des feuilles `rebirth-dashboard.css`, `cards-dashboard.css`, `cards.css`, `tokens.css`, `typography.css`, `midnight-showroom.css`, `signature-surfaces.css`, des tests `color-system.test.ts` et de la configuration d'import CSS dans `layout.tsx`.
- **Contrôles effectués sur les fichiers finaux** : analyse CSS (`tinycss2`, 0 erreur de syntaxe), analyse/transpilation TypeScript de `dispatch-hero.tsx` (0 diagnostic), vérification des contrats visuels et d'accessibilité (surfaces, suppression visuelle du filet rouge et du lavis carmin sur le héro, bruit à 2,8 %, spotlight ≤ 10 %, navigation mobile défilante, cibles tactiles ≥ 44 px, focus visible, RTL sans miroir de la photo, `prefers-reduced-motion`), et vérification des hex/classes interdits par les garde-fous du système de couleurs.
- **Contraste** : calcul WCAG 2.x sur les paires du bandeau et de la carte KPI, y compris les fonds de spotlight estimés pour clair/sombre ; toutes les paires contrôlées sont au moins à 4,5:1 (minimum mesuré : 5,26:1).

## Limites de vérification de cette passe

- **Pas de capture navigateur réelle** : aucun Chromium/Chrome ni serveur Next.js n'est disponible dans le sandbox, comme indiqué dans `docs/redesign/baseline.md`. L'asset `/studio/tucson.webp` récupéré pour l'inspection est également illisible dans le sandbox : son conteneur WebP est corrompu lors du transfert local (signature RIFF/chunk/dimensions invalides). Le chemin de l'asset existant reste toutefois utilisé par le composant ; il n'a pas été remplacé.
- **Pas de build, lint complet, `tsc --noEmit` ni suite Vitest** : le dépôt complet et ses dépendances ne sont pas présents localement. Les résultats historiques et contraintes sont consignés dans `docs/redesign/baseline.md`; les contrôles ci-dessus sont uniquement les contrôles statiques réellement exécutés sur cette passe.
- **Pas de captures `docs/redesign/hero/`** : faute de navigateur et d'image source décodable, aucune capture avant/après des tailles ou thèmes n'est présentée comme une capture de l'application. L'état « avant » est documenté dans `before-audit.md`; les vérifications disponibles et limites sont consignées dans `after-verification.md`.