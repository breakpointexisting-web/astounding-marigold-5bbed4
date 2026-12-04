# Plan de Refonte Complète — AHMED RED CARS Dashboard

## Direction Artistique : « Atelier Grand Tourisme »

Rupture totale avec les grilles de cartes administratives répétitives. Le nouveau tableau de bord adopte une architecture éditoriale et instrumentale inspirée de l'horlogerie automobile, de Linear, Stripe et Ramp :

1. **Identité chromatique renouvelée (Tokens dédiés)** :
   - **Signature Light (« Porcelaine & Carmin »)** : toile pierre chaude (`#F6F5F2`), surfaces stratifiées (`#FFFFFF` avec bordure hairline `#E5E2DC` et ombre de contact multicouche), encre anthracite profond (`#141518`), accent carmin signature AHMED RED CARS (`#C81E2B`), statuts sémantiques haute lisibilité (Émeraude `#0F766E`, Ambre `#B45309`, Cobalt `#1D4ED8`, Carmin `#BE123C`).
   - **Midnight Showroom (« Obsidienne & Titane »)** : fond obsidienne (`#0B0D11`), surfaces graphite stratifiées (`#12151C` / `#181C25` avec liseré lumineux supérieur `rgba(255,255,255,0.08)`), texte ivoire (`#F4F5F7`), carmin lumineux (`#F43F5E` / `#E11D48`), contrastes ≥ 4.5:1 vérifiés.
2. **Nouvelle composition asymétrique (Desktop 1440×900)** :
   - **Bandeau Exécutif Compact (Hero)** : pas de bannière décorative encombrante — un poste de commandement horizontal compact combinant identité agence, date/heure Maroc, sélecteur de période intégré, actions rapides (Nouvelle réservation, Ajouter véhicule, Encaissement) et vignette véhicule phare intégrée.
   - **Ruban Métrique Hybride (KPIs hétérogènes)** : 4 instruments distincts (pas 4 cartes identiques) :
     1. *Taux d'utilisation flotte* avec jauge segmentée proportionnelle en temps réel.
     2. *Revenus encaissés vs Réservé* avec barre de recouvrement comparative.
     3. *Mouvements du jour* (Départs / Retours) avec indicateur de cadence.
     4. *Actions critiques* avec compteur de sévérité et accès direct.
   - **Grille Principale Asymétrique (7/5)** :
     - **Colonne gauche (7 cols)** : *Centre de Commandement « Actions à traiter »* (priorité haute, visible dès le premier écran 1440×900) + *Planning Flotte 7 jours* (timeline horizontale lisible).
     - **Colonne droite (5 cols)** : *Mouvements & Remises du jour* (chronologie visuelle Départs/Retours) + *Intelligence Flotte* (répartition proportionnelle multi-segments).
   - **Zone Analytique & Journal (5/7)** :
     - *Vue Financière* (séparation stricte Réservé / Encaissé / Solde dû / Factures impayées + graphique Recharts).
     - *Journal des Mouvements* (flux chronologique typographié).
3. **Architecture Technique** :
   - Nouveau fichier de tokens & surfaces dédié `src/app/rebirth-dashboard.css` importé dans `src/app/globals.css`.
   - Refonte complète des composants du dashboard (`src/components/cockpit/cockpit-dashboard.tsx`, `dispatch-hero.tsx`, `dashboard-components.tsx`, `daily-revenue.tsx`, `fleet-planning.tsx`) en préservant 100 % des contrats de données (`DashboardData`, `CockpitDashboardProps`), des routes, de l'i18n FR/AR (RTL) et des deux thèmes.
4. **Phases & Commits** :
   - Phase 0 : Baseline, Skills Register, Plan.
   - Phase 1 : Nouveau système de design (tokens, surfaces, typographie, deux thèmes).
   - Phase 2 : Refonte complète du Hero, des KPIs hybrides et du Centre d'Actions.
   - Phase 3 : Refonte Mouvements, Intelligence Flotte, Vue Financière, Planning 7j et Journal.
   - Phase 4 : Validation responsive, RTL arabe, accessibilité, build/lint/tests et rapport final en français.
