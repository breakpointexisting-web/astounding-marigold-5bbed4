# REDESIGN_IDEAS.md — Idées NON construites

> Conformément au brief : **ne pas ajouter de métrique ni de fonctionnalité**. Toute idée de valeur
> est consignée ici et **n'est pas implémentée**. Aucun élément de cette liste n'entre dans la
> refonte sans accord explicite.

## Systémisation (couche présentation, sans effet sur un chiffre affiché)

1. **Échelle d'espacement réelle.** Il n'existe que deux jetons de rythme (`--ds-gap-section 24px`,
   `--ds-pad-card 20px`) face à **5 295 `px` codés en dur**. Une échelle `--ds-space-1…n` absorberait
   la dette sans changer une valeur affichée.
2. **Points de rupture canoniques.** 16 largeurs distinctes, dont `639`/`640`, `767`/`767.98`,
   `1023`/`1023.98`/`1024`, et un `739 px` orphelin. Un jeu canonique (mobile / tablette / desktop /
   large) supprimerait les quasi-doublons.
3. **Retrait progressif des alias `--ck-*`** (170 déclarations contre 683 en `--ds-*`). À faire par
   vagues, en vérifiant les lecteurs ; **jamais** en une passe.
4. **Garder les palettes non gouvernées.** `section-palettes.css` contient 376 `#hex` pour
   **0 jeton**. Les verser dans le système de jetons supprimerait une source de dérive.

## Garde-fous

5. **Étendre la règle CI de PR #722.** PR #722 a nettoyé les tailles et les rayons hors échelle ;
   un contrôle automatique empêcherait leur réapparition (tailles hors échelle, rayons hors échelle,
   nouveaux `#hex` dans les feuilles hors `tokens.css`).

## Accessibilité et thèmes

6. **Mesurer les contrastes** paire par paire (clair + sombre) et publier le tableau. Non mesuré à ce
   stade ; à faire en audit, sans toucher aux teintes sans validation.
7. **Compléter l'élévation sombre.** `--ds-elev-1` et `--ds-elev-2` valent `none` ; si une hiérarchie
   sombre s'avère nécessaire, la traiter comme une décision de design, pas comme un correctif.
8. **Documenter la couche `vivid`.** Elle délègue proprement à des primitives (`--bg-page`,
   `--surface`, `--border`) mais n'est décrite dans aucun document de design.
