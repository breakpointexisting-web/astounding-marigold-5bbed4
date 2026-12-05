# Audit « Avant » — Bandeau Héro (« Centre de pilotage ») & 1re Carte KPI (« Dossiers critiques »)

- **Branche** : `feat/card-design-system-monolith` (avant modification : HEAD `9c6282a6662f6fca1aa8a95e064c21be0d0a842f`)
- **Périmètre strict** : uniquement le bandeau héro (`DispatchHero` / `.rb-hero`) et la 1re carte KPI (`Dossiers critiques` / `.rb-instrument[data-metric="critical"]`).

## État « Avant » constaté dans le code

### 1. Bandeau Héro (`.rb-hero`)
- **Surface & teinte rouge excessive** :
  - `src/app/rebirth-dashboard.css` : dégradé marron/rouge `--rb-surface-hero: linear-gradient(135deg, #16181F 0%, #1F1B20 55%, #2B151A 100%)` et filet rouge supérieur `.rb-hero::before` (`height: 2px`).
  - `src/app/cards-dashboard.css` : surcharge avec `--cx-mono-bg` à coin bordeaux (`#1E141A` / `#26141C`), halo radial carmin `rgba(142, 27, 43, 0.38)` sur `.rb-hero::before` et grille `.rb-hero::after`.
- **Doublons de télémétrie** :
  - `src/components/cockpit/dispatch-hero.tsx` : pastilles `.rb-hero-telemetry-chips` (`disponibles`, `Occupation %`) redondantes avec la bande KPI et la section Flotte.
- **Navigation en pilules & statut** :
  - `.rb-hero-status-pill` affiche un badge pilule générique (`Priorités critiques à traiter`) au lieu d'une phrase de situation construite depuis les données réelles du `snapshot`.
  - `.rb-hero-jumps` utilise des boutons pilules arrondis (`border-radius: 999px`) avec flèches descendantes (`ArrowDown`).
- **Typographie & hiérarchie** :
  - Titre `h1.rb-hero-title` avec approche trop serrée (`letter-spacing: -0.025em` / `-0.028em`) risquant de coller les mots.
  - Salutation `.rb-hero-greeting` placée en ligne à côté du titre dans `.rb-hero-title-row` au lieu d'une ligne secondaire dédiée.
- **CTA & discipline du rouge** :
  - `.rb-btn-primary` utilise `#C81E2B` (clair) / `#F43F5E` (sombre) avec lueur `box-shadow: 0 4px 14px rgba(200, 30, 43, 0.35)` au lieu du rouge de marque du logo (`#8E1B2B`) sans lueur.
  - `.rb-hero-dot` porte un halo rouge diffus (`box-shadow: 0 0 0 3px rgba(200, 30, 43, 0.28)`).
- **Mise en scène véhicule & mobile** :
  - `/studio/tucson.webp` flottant (`max-width: 280px`) avec simple `drop-shadow`, sans projecteur neutre, sans fondu par masque, sans ombre de contact ni reflet au sol.
  - Masqué entièrement en dessous de `960px` (`@media (max-width: 960px) { .rb-hero-visual { display: none; } }`).

### 2. Première Carte KPI (« Dossiers critiques »)
- `src/app/cards-dashboard.css` : `.rb-instrument[data-metric="critical"]` force un fond noir monolithique (`background: var(--cx-mono-bg)`, texte clair `--cx-mono-ink`) et un bandeau supérieur dégradé carmin (`#8E1B2B` → `#D9485B`), rompant la cohérence avec les 3 cartes sœurs et créant un deuxième bloc noir concurrent du bandeau héro.
- `src/app/rebirth-dashboard.css` : bordure latérale épaisse `border-inline-start: 3px solid var(--rb-danger)`.
