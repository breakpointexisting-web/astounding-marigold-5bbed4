# AHMED RED CARS — Carnet de route

**Direction artistique du site public · Septembre 2026**

Une agence de location n’a pas à ressembler à une marque de course. Son rôle est de donner envie de partir, puis de rendre le départ simple. Le système associe donc la précision d’un document de voyage à la chaleur de l’hospitalité marocaine.

Ce système concerne **le site public uniquement**. Les interfaces, les composants et les API de l’application de gestion située à la racine du dépôt ne sont pas refondus.

## 1. Audit de départ

L’audit porte sur le code du site public `01c9717d26863588f56c056fc152d5e4ead202b2`, récupéré depuis `site-public`, et sur son rendu navigateur avec les données de repli. Il ne constitue pas un audit des données de production.

| Constat | Conséquence | Décision |
|---|---|---|
| Fond `#060608` sur presque toute la page | Absence de rythme, lecture lourde | Le papier devient la surface principale ; l’encre ponctue la composition |
| Rouge `#ff2a36` sur les bordures, prix, titres, boutons et halos | La couleur ne distingue plus rien | Le rouge devient un repère de marque et un signal d’action |
| Supercar de fond, halos et ombres colorées | Codes « racing », décalage avec la flotte | Univers du voyage au Maroc et illustrations de modèles explicitement identifiées |
| Grilles de trois cartes répétées dans presque toutes les sections | Tous les contenus paraissent équivalents | Double page éditoriale, catalogue ouvert, liste de services, ligne de parcours et citation |
| Typographie système uniforme et très grasse | Peu de caractère, peu de respiration | Contraste éditorial / fonctionnel / documentaire |
| Formulaire de sept champs dès le hero | Effort trop important avant le choix d’un véhicule | Lieu + dates, puis choix du véhicule et détails |
| Dégradés, rayons et ombres omniprésents | Profondeur artificielle | Surfaces, filets et proportions construisent la profondeur |
| Champs parfois sans association `label`, liens englobant des boutons, état de confirmation sans réservation | Obstacles au clavier et retours trompeurs | Contrôles nommés, liens sémantiques, états explicites et vérifiés |

## 2. Idée structurante

**« La route est à vous. »**

La marque accompagne, elle ne s’impose pas. Trois signes relient les écrans :

1. **Le repère rouge** : un filet court, un point carré, un numéro d’étape. Il guide le regard comme un repère dans un carnet.
2. **La double page** : texte et image dialoguent sans se superposer. Le texte n’a plus besoin d’un voile, d’un halo ou d’un dégradé pour rester lisible.
3. **Le document précis** : prix tabulaires, lignes fines, champs correctement alignés et récapitulatifs sans ambiguïté.

Le mot-symbole est recomposé en capitales compactes. Le monogramme dessine un A traversé par les marques d’une route. Le logo historique reste disponible dans `public/arc-logo.png` ; aucun fichier de marque de l’application de gestion n’est remplacé.

## 3. Système chromatique

Les tokens vivent dans `src/app/globals.css`. Les couleurs sémantiques Tailwind sont raccordées à ces variables, pas à une seconde palette.

### Les matières

| Fonction | Token | Valeur | Intention |
|---|---|---|---|
| Surface principale | `--paper` | `#faf9f6` | Blanc légèrement chaud, adapté aux grandes surfaces et aux longs textes |
| Surface secondaire | `--ivory` | `#f0ede6` | Ivoire minéral ; chapitrage, hero, repères de prix |
| Surface active / creusée | `--ivory-deep` | `#e6e1d7` | Contrôles indisponibles, contraste de matière sans ombre |
| Surface de saisie / surélevée | `--white` | `#ffffff` | Champs, recherche, fiche de réservation, document |
| Surface sombre / texte principal | `--ink` | `#242522` | Presque noir, sans bleu marine ; densité et chaleur retenue |
| Texte intermédiaire | `--ink-soft` | `#41433d` | Lecture fonctionnelle, icônes, hover des actions sombres |
| Texte secondaire | `--muted` | `#686b62` | Descriptions, légendes, aides |
| Placeholder | `--faint` | `#72766b` | Discret mais lisible sur la surface blanche des champs |
| Séparation structurelle | `--line` | `#dddcd4` | Filets entre contenus, pas contours décoratifs |
| Limite interactive | `--line-strong` | `#8b8e83` | Délimitation des champs et contrôles, distincte des filets structurels |

L’ivoire tire légèrement vers la pierre ; l’encre contient une inflexion végétale très faible. Ils dialoguent avec le sable et l’olivier de l’imagerie. Le blanc pur est réservé aux zones où l’on choisit, saisit ou vérifie.

### Le rouge laqué

| Fonction | Token | Valeur |
|---|---|---|
| Signature / action décisive | `--red` | `#ad302c` |
| Hover de l’action rouge | `--red-hover` | `#8b2523` |
| Action pressée | `--red-active` | `#72201f` |
| Signature sur fond sombre | `--red-on-dark` | `#df776a` |
| Surface d’accent | `--red-soft` | `#f7eae5` |

**Autorisé** : RED dans la marque, repères de chapitre, position active, recherche, confirmation de réservation, signature de contrat, focus sur fond clair.

**Pas par défaut** : les titres, les prix, toutes les icônes, toutes les bordures et tous les boutons. Le contact, la découverte et les actions de navigation restent en encre ou en contour.

Sur fond sombre, le rouge est éclairci **pour conserver le contraste**, pas pour produire un effet néon. Le focus de ces zones utilise également `--red-on-dark`.

### Les états

| État | Texte / icône | Fond | Expression |
|---|---|---|---|
| Disponible / succès | `#42634e` | `#edf3ec` | Vert sauge profond, avec libellé et marqueur |
| Attention | `#88642e` | `#f8f0df` | Ocre retenu, sans jaune fluorescent |
| Information | `#4d6170` | `#eaf0f3` | Bleu-gris documentaire, réservé aux informations système |
| Erreur | `#a52a36` | `#faeaec` | Carmin distinct de l’action de marque ; icône et message associés |

Aucun état ne dépend de sa couleur seule. Le rouge de marque n’est pas utilisé comme substitut d’un message d’erreur.

### Contrastes calculés

Ratios sRGB des couleurs fixes, indépendamment des contrôles automatiques :

| Combinaison | Ratio |
|---|---:|
| Encre sur papier | 14,64:1 |
| Texte secondaire sur ivoire | 4,64:1 |
| Blanc sur rouge de marque | 6,49:1 |
| Rouge sur papier | 6,16:1 |
| Rouge éclairci sur encre | 5,13:1 |
| Bordure interactive sur blanc | 3,34:1 |
| Placeholder sur blanc | 4,65:1 |
| Succès sur son fond | 5,96:1 |
| Attention sur son fond | 4,74:1 |
| Erreur sur son fond | 6,05:1 |
| Information sur son fond | 5,60:1 |

Les filets non interactifs peuvent être plus subtils : ils n’ont pas le même rôle que la limite d’un champ.

## 4. Typographie

| Famille | Usage | Réglage |
|---|---|---|
| **Instrument Serif** | Grandes ouvertures, titres de section, citation | Poids 400 ; contrastes de dessin plutôt que graisse excessive |
| **Instrument Sans variable** | Navigation, texte, fiches, formulaires, prix | 400–650 selon le rôle ; poids 500/550 pour les informations importantes |
| **IBM Plex Mono** | Repères numérotés, références, micro-légendes | 400 ; espacement maîtrisé, jamais pour de longs paragraphes |
| **Tajawal** | Lecture arabe et titres RTL | Interlignage propre ; pas d’italique artificiel pour les grands titres |

Toutes les polices sont **auto-hébergées via Fontsource**. Aucune requête Google Fonts.

- Hero : 66–108 px selon la largeur ; retour à la ligne éditorial contrôlé.
- H1 intérieur : 48–88 px ; réservation volontairement moins monumentale.
- H2 : 38–62 px ; présence sans poids lourd.
- Titres fonctionnels : 18–23 px en sans-serif.
- Texte : 14–15 px, interlignage 1,7 environ ; 13 px pour les descriptions secondaires.
- Formulaires : 15 px sur grand écran, **16 px sur mobile** pour éviter le zoom de saisie.
- Microcopy : 10–12 px ; les plus petits repères non essentiels sont réservés aux légendes et à la marque.
- Prix : chiffres tabulaires, graisse contenue, devise et unité secondaires. Le montant ne devient pas rouge par défaut.

L’arabe conserve la marque latine en LTR, mais possède son propre rythme de lecture. Les catégories connues sont traduites à l’affichage, sans modifier leurs valeurs en base.

## 5. Grille et rythme

- Conteneur : **1 320 px maximum**, centré.
- Gouttière : `clamp(20px, 4.6vw, 72px)` ; 24 px sur mobile, 18 px sous 360 px.
- Rythme des sections : `clamp(64px, 7.5vw, 112px)`.
- Échelle dominante : 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 112 px. Les ajustements optiques concernent les icônes, la typographie et les filets.
- Hero : deux colonnes dans un rapport 0,92 / 1,08 ; asymétrie légère, pas de texte posé sur la photographie.
- Catalogue : 3 colonnes, puis 2 et 1 ; les séparations et le pied tarifaire restent alignés.
- Récit de marque : image / texte dans un rapport 0,88 / 1,12.
- Page légale : sommaire latéral et colonne de lecture ; le sommaire quitte le mode sticky sur mobile.
- Réservation : largeur de lecture limitée à 920 px. Les groupes sont séparés, pas enfermés dans une succession de grosses cartes.

Seuils de composition : 1 180, 1 024, 768, 480 et 360 px. Ils correspondent aux changements réels de densité, pas à une réduction proportionnelle du desktop.

## 6. Famille de composants

| Composant | Expression |
|---|---|
| Header | Masthead opaque, petit bandeau de contact, navigation à point rouge actif |
| Navigation mobile | Panneau dédié, grands liens, verrouillage du fond, focus piégé, Échap et restitution du focus |
| Hero | Double page ivoire, serif italique français, photographie d’ambiance, cartouche de légende en encre |
| Recherche | Feuille blanche, cellules séparées, trois informations seulement, CTA rouge unique |
| Fiche de catalogue | Image, nom, essentiels, prix et lien ; aucune ombre ni boîte flottante |
| Filtres | Catégories visibles, filtres complémentaires repliables, état actif en encre, compteur et remise à zéro |
| Bouton | Rayon 3 px, 48 px par défaut, 44 px compact, 54 px décisif |
| Champ / select | Blanc, contour identifiable, label associé, focus rouge, flèche explicite pour le select |
| Badge | Petit marqueur + texte ; teinte sémantique assourdie, jamais une couleur sans libellé |
| Tableau tarifaire | Filets horizontaux, libellés à gauche et montants alignés, TVA explicitée |
| Services | Index et texte en liste, pas une nouvelle grille de cartes à ombre |
| Témoignage | Une citation éditoriale à la fois ; navigation manuelle, pas de carrousel automatique |
| FAQ | Accordéon natif, index, signe + qui devient × ; fonctionne au clavier |
| Modal | Agrandissement photographique dans un `dialog` natif ; focus et fermeture gérés par le navigateur |
| Réservation | Étapes numérotées ; devis actualisé, options sélectionnées en encre, consentement explicite |
| Confirmation | Feuille blanche à filet supérieur rouge, référence documentaire, montants tabulaires, impression possible |
| Signature | Même feuille documentaire, encre foncée sur canvas clair, validation explicite avant envoi |
| Notification | Bloc contextualisé avec icône, texte et filet sémantique ; pas de toast décoratif permanent |
| Chargement | Réserve l’espace et annonce son état ; pas de spinner sans explication |
| Vide / erreur | Message compréhensible + issue possible : ajuster, recommencer, contacter ou revenir |
| Footer | Encre, marque lisible, navigation resserrée, informations de contact issues de l’agence |

### Interactions

- Pas de bouton imbriqué dans un lien : `Button` et `ButtonLink` sont deux éléments sémantiques distincts.
- Le devis est invalidé dès qu’une date ou une option change. Un résultat réseau ancien ne peut pas remplacer la demande courante.
- Une date vide ne provoque plus d’erreur JavaScript.
- Une demande n’est pas envoyable tant que la disponibilité n’est pas vérifiée.
- Un échec conserve la saisie et propose une reprise.
- Une référence inconnue n’affiche jamais « demande enregistrée ».
- La carte Google Maps n’est chargée qu’après une action explicite.
- Les liens téléphone, email et WhatsApp exploitent les coordonnées de l’agence.

## 7. Lumière et mouvement

La profondeur provient de trois différences : **papier / blanc**, **filet structurel / limite interactive**, **surface / document**.

Deux ombres seulement : une élévation très courte pour la recherche et les documents ; une ombre plus lisible pour les contenus réellement superposés. Les fiches du catalogue n’ont pas d’ombre.

Aucun gradient décoratif, halo, néon, glassmorphism ou blob. Les photographies ne sont pas recouvertes d’un gradient de lisibilité.

Le mouvement reste local : 160 ms pour le trait et la pression, zoom photographique de 1,025 au survol, rotation du signe de FAQ. Les couleurs des boutons changent sans interpolation entre un état désactivé et actif : on évite un contraste intermédiaire insuffisant.

`prefers-reduced-motion` neutralise les transitions et le défilement animé. Aucun contenu n’attend une animation pour être visible.

## 8. Responsive et accessibilité

Le mobile est une autre composition : texte puis image et légende, recherche en deux rangées, menu dédié, catalogue en une colonne sous 480 px. Les tableaux restent dans leur largeur disponible ; les coordonnées et messages longs peuvent revenir à la ligne.

- Focus visible de 2 px, décalé de 5 px ; variante éclaircie sur l’encre.
- Contrôles tactiles de 44 px minimum dans les principaux parcours mobiles.
- Lien d’évitement et régions sémantiques.
- `aria-current`, `aria-expanded`, `aria-pressed`, `aria-busy` et annonces d’état adaptées.
- Labels explicitement associés aux contrôles.
- Dialog natif ; menu mobile avec fond `inert` et restauration du focus.
- Images dimensionnées ; description de l’ambiance et distinction photo / illustration.
- La signature dessinée conserve une alternative de contact pour les utilisateurs qui ne peuvent pas utiliser un pointeur ; cette refonte ne prétend pas modifier le régime légal de la signature.

## 9. Contenu, images et vérité des états

Les cinq nouveaux visuels de `public/images/` sont **générés**, puis convertis en WebP local :

- `morocco-road.webp` : ambiance de voyage ; ne prétend pas représenter un véhicule précis de la flotte.
- `morocco-architecture.webp` : ambiance d’hospitalité ; ne prétend pas montrer les locaux de l’agence.
- `vehicle-logan.webp`, `vehicle-clio.webp`, `vehicle-tucson.webp` : illustrations de modèles, marquées comme telles à l’écran. Les photos réelles de la base restent prioritaires ; une photo absente n’est pas remplacée par l’image d’un autre modèle.

Les témoignages hérités du site initial ne sont pas vérifiés. Ils sont donc **explicitement signalés comme témoignages de présentation**, sans note agrégée ni affirmation d’avis certifiés. Ils devront être remplacés par des témoignages autorisés avant publication commerciale.

Sans configuration de base, le site garde son mode de démonstration existant. Le footer et les formulaires le signalent. Les demandes de démonstration ne déclenchent plus d’email ou de notification réelle. Le contact ne prétend plus transmettre un message lorsque son stockage échoue.

## 10. Fichiers de référence

| Fichier | Responsabilité |
|---|---|
| `src/app/globals.css` | Matières, tokens sémantiques, grille, typographie, composants et responsive |
| `src/lib/brand-copy.ts` | Expression éditoriale FR / AR et catégories traduites |
| `src/lib/messages.ts` | Dictionnaire métier existant |
| `src/lib/journey.ts` | Dates et transmission des paramètres du parcours |
| `src/components/ui/` | Boutons, champs, badges et titres de section |
| `src/components/site/` | Compositions et interactions du site public |
| `tests/public-site.spec.ts` | Parcours, responsive, clavier, RTL et contrôles axe |
| `SOURCE.md` | Provenance du site repris et limite du périmètre |

### Maintenir l’identité

1. Choisir un rôle avant de choisir une couleur.
2. Privilégier une séparation par espace ou filet avant d’ajouter une boîte.
3. Réserver le rouge à une information ou action qui le mérite.
4. Ne pas inventer de nouvelle graisse, ombre ou arrondi pour une section isolée.
5. Tester le contenu long, l’absence d’image, l’échec réseau et l’arabe autant que le cas idéal.
6. Valider les affirmations commerciales, les photos et les avis avant de les publier.
