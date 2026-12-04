# Règles Chromatiques Strictes — Round 4 (AHMED RED CARS)

## Principes directeurs

1. **85 % de surfaces neutres** : échelle graphite / ivoire (`--r4-canvas`, `--r4-surface`, `--r4-hairline`, `--r4-ink`, `--r4-muted`).
2. **Rouge de marque strictement réservé** (`--r4-brand`) : logo, CTA principal (`Nouvelle réservation`) et marqueur de navigation active uniquement. **Jamais utilisé pour un statut.**
3. **Palette de statuts distincte du rouge de marque** : chaque statut associe toujours **couleur + icône + libellé texte** (jamais la couleur seule).
4. **États de flotte daltonisme-compatibles** : 5 couleurs distinctes avec pastille dans la légende, séparées des couleurs de graphiques.
5. **Aucune bordure ou teinte décorative** : liens, onglets, barres de graphiques et contrôles utilisent les tokens neutres (`--r4-ink`, `--r4-muted`, `--r4-hairline`).

## Table des tokens (Signature Light & Midnight Showroom)

| Rôle | Token CSS | Signature Light | Midnight Showroom | Contraste texte (WCAG AA ≥ 4.5:1) | Usage exclusif |
| --- | --- | --- | --- | --- | --- |
| **Toile** | `--r4-canvas` | `#F7F6F3` | `#0B0D12` | — | Fond de page |
| **Surface élevée** | `--r4-surface` | `#FFFFFF` | `#131720` | — | Panneaux analytiques (Flotte, Finances) uniquement |
| **Surface douce** | `--r4-surface-subtle` | `#F1EFEA` | `#1A1F2B` | — | Bandes, contrôles, piste de barre |
| **Filet** | `--r4-hairline` | `#E4E1DA` | `rgba(255,255,255,0.10)` | — | Séparateurs de sections ouvertes |
| **Encre principale** | `--r4-ink` | `#14161A` | `#F2F4F8` | 16.4:1 / 16.8:1 | Titres, valeurs, liens, onglet actif, barres de graphique |
| **Encre secondaire** | `--r4-muted` | `#525866` | `#9CA3B2` | 6.6:1 / 7.2:1 | Sous-titres, métadonnées, légendes |
| **Marque (Grenat)** | `--r4-brand` | `#8E1B2B` | `#E11D48` | 7.6:1 / 4.8:1 | Logo, CTA principal, nav active UNIQUEMENT |
| **Statut Critique** | `--r4-status-critical` | `#C2410C` | `#FB923C` | 5.1:1 / 8.5:1 | Retours en retard, documents expirés, impayés critiques (avec icône + texte) |
| **Statut Alerte** | `--r4-status-warning` | `#9A6700` | `#FBBF24` | 4.8:1 / 11.2:1 | Échéances imminentes, maintenance bloquante |
| **Statut OK / Dispo** | `--r4-status-ok` | `#0F766E` | `#2DD4BF` | 5.3:1 / 10.6:1 | Disponible, terminé, conforme |
| **Statut Info** | `--r4-status-info` | `#1D4ED8` | `#60A5FA` | 6.4:1 / 7.6:1 | En cours, départ planifié |
| **Statut Terminé** | `--r4-status-done` | `#525866` | `#9CA3B2` | 6.6:1 / 7.2:1 | Clôturé, passé |
| **Flotte — Louée** | `--r4-fleet-rented` | `#1D4ED8` | `#60A5FA` | — | Segment & pastille légende |
| **Flotte — Réservée** | `--r4-fleet-reserved` | `#7C3AED` | `#A78BFA` | — | Segment & pastille légende |
| **Flotte — Disponible** | `--r4-fleet-available` | `#0F766E` | `#2DD4BF` | — | Segment & pastille légende |
| **Flotte — Atelier** | `--r4-fleet-maintenance` | `#B45309` | `#FBBF24` | — | Segment & pastille légende |
| **Flotte — Hors service** | `--r4-fleet-out` | `#64748B` | `#94A3B8` | — | Segment & pastille légende |
