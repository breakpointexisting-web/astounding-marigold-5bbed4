<!-- coderabbit-ai-generated:v1 -->

# Centre de pilotage — Nuit forêt et lime

Le changement porte sur le bandeau et sa rangée de KPI. Les quatre accès rapides déplacent le focus sur le titre de destination et mettent à jour le fragment sans effacer la période. Les départs et retours ouvrent le journal filtré au jour de l’agence. Le compteur provient de `todayCounts`, jamais du nombre de lignes chargées dans le journal.

Le Tucson WebP existant conserve ses proportions et son orientation en arabe. La lumière, le reflet, le masque de silhouette et la ligne périphérique sont décoratifs. Le vert lime signale l’identité du bandeau et le focus ; l’état positif emploie un vert distinct. Le rouge de marque est réservé à la réservation. Les états critiques et les échéances emploient leurs propres textes, icônes et couleurs. Les deux KPI restants ont la même surface.

## Dimensions et captures

À 1440 × 900, le bandeau passe de **301 à 188 px** de haut ; à 390 px, de **300 à 218 px**. La largeur disponible à 1440 est **1 129 px**, la sidebar et les marges du cockpit étant conservées. Le début de la file d’actions est visible à 1440 × 900 et 1366 × 768. À 320 et 390 px, les deux groupes se parcourent horizontalement à l’intérieur du bandeau.

- `before/` et `after/` : 1440 × 900, 1366 × 768, 390 × 844, 320 × 740 ; français et arabe ; éditions Signature et Midnight.
- `after/frame-{0,5,12}.png` : gros plans où le temps local des animations est fixé à 0, 5 et 12 secondes. `after/reduced-motion.png` : préférence de réduction active.
- `after/states/` : 12 captures de l’application connectée sur données synthétiques interceptées en test. Inclut zéro, une, deux et six alertes ; BMW M5 avant/après retrait ; erreur initiale ; valeurs conservées après échec du rafraîchissement ; reprise et chargement.

## Vérifications

| Contrôle | Avant | Après |
| --- | --- | --- |
| Build de production | Réussi | Réussi |
| ESLint / TypeScript séparé du build | Réussis | Réussis |
| Vitest complet | 494 réussis / 509 | 497 réussis / 512 |
| Échecs | 15 tests de dates Casablanca | Les mêmes 15 ; les 3 nouveaux tests passent |
| JS moderne de l’entrée cockpit | 1 051 273 o | 1 055 186 o |
| CSS de l’entrée cockpit | 520 145 o | 535 014 o |
| JS + CSS, compression gzip niveau 6 par fichier | 418 152 o | 423 746 o (+5 594 o) |
| Images utilisées par le bandeau | 160 806 o | 62 304 o (−98 502 o) |

La taille d’entrée est celle des fichiers uniques de la page de production, hors HTML, polices et chunks différés. Aucune dépendance ajoutée. Vérifications : `bun run build`, `eslint .`, `tsc --noEmit --incremental false` et `vitest run --maxWorkers=2` dans deux copies figées avec les mêmes dépendances.

Chromium de Preview a vérifié les quatre ancres et le focus au clavier, les filtres Départs/Retours, les libellés singulier/pluriel et l’heure suivante, le compteur des alertes supplémentaires, le dossier de facture exact, le comportement d’un dossier retiré et la création de réservation jusqu’à l’ouverture du formulaire. Aucun formulaire n’a été soumis. Les essais tactiles vérifient le défilement du rail, l’ouverture de la fiche d’alerte de la démo, l’infobulle au focus, la suspension hors écran, la réduction des animations et l’orientation de la photo en RTL. Le rafraîchissement de la démo préserve la période ; un compteur indisponible reste inconnu.

Le contrôle du contraste a échantillonné le fond rendu sous les textes en français à trois instants animés, dans les deux éditions, après l’entrée. Minimum relevé : **4,94:1** à 1440 px et **5,17:1** à 390 px. Ce relevé ne certifie pas chaque image intermédiaire ni chaque combinaison de données.

## Performance et limites

Le faisceau tourne par transformation d’une texture fixe ; l’angle du dégradé n’est pas recalculé à chaque image. Aucun écouteur de pointeur, aucune parallaxe et aucun rafraîchissement automatique. La trace Chromium des builds de production, à CPU ×4 et à 1440 px, a relevé un **CLS identique avant et après : 0,0000863**, attribué à l’en-tête de l’application. Aucun déplacement attribué au bandeau sur cet échantillon. La page entière n’atteint donc pas un zéro strict.

Sur environ six secondes de mesure avec traçage, le 95e percentile des intervalles d’image est passé de 16,8 à 33,4 ms ; sept intervalles ont dépassé 34 ms après modification. Sur une fenêtre stabilisée sans trace, le 95e percentile avec les effets actifs était de 16,8 ms. Ces mesures du navigateur cloud ne constituent pas une garantie de 60 images/s sur appareil physique.

Le cockpit connecté réutilise le chargeur et les permissions existants. Un retard lié ouvre la réservation, une facture identifiée ouvre cette facture et une échéance véhicule ouvre **la fiche du véhicule concerné**. Le contrat existant ne propose pas de lien vers le fichier documentaire individuel. Les alertes sans destination précise restent dans la liste accessible via +N. Dans la démo publique, les alertes ouvrent leur détail de démonstration ; elle ne dispose pas des dossiers métier de l’application connectée. Un retrait est annoncé comme un retrait d’alerte : sa disparition seule ne prouve pas qu’un retour a été enregistré.

## Fichiers applicatifs et test

- `src/components/cockpit/dispatch-hero.tsx` : structure, commandes, états et annonces.
- `src/components/cockpit/forest-hero.css` : tokens, lumière, typographie, adaptations RTL/mobile et surfaces des deux KPI.
- `src/components/cockpit/hero-selectors.ts` : projection des alertes et du prochain mouvement, sans écriture.
- `src/components/cockpit/cockpit-dashboard.tsx` : branchement du bandeau, des ancres et de la rangée KPI.
- `src/components/cockpit/cockpit-app.tsx` : transmission de l’état de fraîcheur déjà connu.
- `tests/hero-selectors.test.ts` : trois tests sur les destinations, les priorités et l’heure disponible.
- Documentation : `docs/redesign/skills-register.md` et le présent dossier de captures.

Aucun changement d’API, de schéma, de route, de permission, de logique financière ou de réservation. Aucun accès à des données clientes. La référence avant est le commit local `7e9e73c` ; les modifications antérieures du cockpit y sont conservées.
