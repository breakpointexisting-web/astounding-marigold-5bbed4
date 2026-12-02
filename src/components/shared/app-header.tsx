"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/shared/app-icon";
import { TypeIcon, type InformationType } from "@/components/shared/semantic-colors";
import { useIsPreloadingNavigation } from "@/components/shared/navigation-readiness";

/* ============================================================
   <AppHeader /> — EN-TÊTE DE PAGE
   ------------------------------------------------------------

   Un seul vocabulaire, clair et posé :

   · BARRE DU HAUT (mobile) — 52 px, surface blanche, filet bas d'un
     pixel, titre de page à gauche en 15/600. Le titre du bloc sort de
     l'écran ? Il glisse en fondu (150 ms) dans la barre — pattern
     « large title », piloté par une sentinelle + IntersectionObserver
     (jamais d'écouteur scroll).
   · BLOC TITRE — surface blanche, filet bas, sans rayon sur mobile
     (il forme un seul en-tête avec la barre) ; sur desktop une bande
     blanche à rayon 12 px, identique à la largeur des cartes.
     Titre 28/600 (-0.021em), eyebrow 11 px capitales, sous-titre 13 px
     secondaire. Actions à droite, dans l'ordre de lecture.
   · HERO (Tableau de bord) — eyebrow datée, salutation, résumé sur une
     ligne, puis la tuile « Revenus du mois » à droite : surface
     secondaire, filet, montant tabulaire 28/600. Aucun aplat sombre,
     aucun dégradé, aucune lueur.
   · STAT UTILE — delta positif = vert d'entreprise, delta négatif =
     rouge d'entreprise, toujours accompagné d'une légende (le signe ne
     repose jamais sur la seule couleur).

   Le <header> porteur est en `display: contents` : il n'ajoute aucune
   boîte dans la feuille qui défile.
   ============================================================ */

/* ------------------------------------------------------------
   TOKENS — source unique des couleurs de l'en-tête (mobile).
   Règle DS « clair net » : barre ET bloc titre posés sur la SURFACE
   blanche (bg-ck-surface) avec un filet bas --ck-line — plus jamais la
   barre de la couleur du canevas. text #171717 · muted #525252 ·
   brand #2563EB · navy #0B1F4D (bannière desktop, inchangée).
   ------------------------------------------------------------ */
const HEADER_TOKENS = {
  /** Barre du haut : surface blanche opaque, filet d'un pixel, aucun flou. */
  barBg: "bg-ck-surface dark:bg-ck-surface",
  /** Bordure de la barre : transparente au repos, filet une fois défilée. */
  barBorderRest: "border-transparent",
  barBorderScrolled: "border-border dark:border-ck-line",
  /** Boutons de la barre : 36 px, icônes encre secondaire. */
  barButton:
    "flex h-9 w-9 shrink-0 items-center justify-center rounded-control",
  barTitle: "text-text-title dark:text-ck-ink",
  /** Grand titre du bloc — même encre que le reste de la page. */
  fgTitle: "text-text-title dark:text-ck-ink",
  /** Sous-titre, résumé, eyebrow. */
  fgMuted: "text-text-subtitle dark:text-ck-muted",
  fgFaint: "text-text-subtitle dark:text-ck-muted",
  /** Plein bord mobile : annule le p-3 horizontal de la zone de contenu. */
  bleed: "-mx-3 lg:mx-0",
  /** Rayon de la bande d'introduction. */
  radius: "lg:rounded-card",
  /** Plus aucun dégradé : le bloc d'introduction est une surface blanche. */
  gradientDown: "",
  gradientDiagonal: "",
  /** Aucune lueur décorative. */
  glowStyle: {} as React.CSSProperties,
  cardGlowStyle: {} as React.CSSProperties,
} as const;

/**
 * Bouton de la barre du haut (mobile) — grappe partagée par tous les
 * contrôles de la barre : menu (AppHeader), recherche (page.tsx), cloche
 * (NotificationsMenu), avatar (UserMenu). 44 px rond, icône #171717,
 * actif slate-200/60. Exportée pour que la coque et les menus gardent
 * exactement les mêmes états (un seul endroit).
 */
export const HEADER_BAR_CONTROL =
  "text-ck-ink transition-colors hover:bg-ck-ink/5 active:bg-ck-line/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ck-brand-ink max-lg:dark:text-ck-ink dark:lg:text-foreground dark:hover:bg-ck-surface/5 max-lg:max-h-[44px] max-lg:max-w-[44px]";

/* ------------------------------------------------------------
   Chrome — la coque (page.tsx) fournit la barre mobile : mêmes
   composants et mêmes handlers qu'avant (tiroir, recherche, cloche,
   menu avatar). Sans fournisseur (page /demo), pas de barre.
   ------------------------------------------------------------ */
type AppHeaderChrome = {
  /** Titre affiché en fondu dans la barre quand le grand titre sort. */
  title: string;
  /** Ouverture du tiroir latéral (handler existant). */
  onMenu?: () => void;
  /** Contrôles de droite : recherche · cloche · avatar (44 px). */
  controls?: React.ReactNode;
  /** Champ de recherche mobile plein-bar (rendu au-dessus de la barre). */
  overlay?: React.ReactNode;
};

type AppHeaderChromeContextValue = AppHeaderChrome & {
  titleScrolledAway: boolean;
  setTitleScrolledAway: React.Dispatch<React.SetStateAction<boolean>>;
};

const AppHeaderChromeContext = React.createContext<AppHeaderChromeContextValue | null>(
  null,
);

export function AppHeaderChromeProvider({
  value,
  children,
}: {
  value: AppHeaderChrome;
  children: React.ReactNode;
}) {
  const [titleScrolledAway, setTitleScrolledAway] = React.useState(false);
  const contextValue = React.useMemo(
    () => ({ ...value, titleScrolledAway, setTitleScrolledAway }),
    [value, titleScrolledAway],
  );

  return (
    <AppHeaderChromeContext.Provider value={contextValue}>
      {children}
    </AppHeaderChromeContext.Provider>
  );
}

/**
 * Barre mobile persistante : elle est montée une seule fois par la coque,
 * hors des vues qui changent à la navigation. Les pages ne rendent plus que
 * leur bloc titre et pilotent l'état du titre compact via la sentinelle.
 */
export function AppHeaderMobileBar() {
  const { t } = useI18n();
  const chrome = React.useContext(AppHeaderChromeContext);

  if (!chrome) return null;

  return (
    <div
      className={cn(
        "sticky top-0 z-30 -mx-3 pt-[env(safe-area-inset-top,0px)] lg:hidden",
        HEADER_TOKENS.barBg,
      )}
    >
      <div
        className={cn(
          "flex h-14 items-center gap-1 border-b px-2",
          chrome.titleScrolledAway
            ? HEADER_TOKENS.barBorderScrolled
            : HEADER_TOKENS.barBorderRest,
        )}
      >
        <button
          type="button"
          onClick={chrome.onMenu}
          aria-label={t("nav.more")}
          className={cn(HEADER_TOKENS.barButton, HEADER_BAR_CONTROL)}
        >
          <AppIcon name="menu" size="md" />
        </button>

        <p
          aria-hidden={!chrome.titleScrolledAway}
          className={cn(
            "min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight",
            HEADER_TOKENS.barTitle,
            "transition-opacity duration-[var(--ck-dur-1)] ease-[var(--ck-ease)] motion-reduce:transition-none",
            chrome.titleScrolledAway ? "opacity-100" : "opacity-0",
          )}
        >
          {chrome.title}
        </p>

        <div className="flex shrink-0 items-center gap-1">
          {chrome.controls}
        </div>
      </div>

      {chrome.overlay}
    </div>
  );
}

export function AppHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  mobileActions,
  highlight,
  typeIcon,
  variant = "page",
  loading = false,
  className,
  subtitleClassName,
}: {
  /** Titre de la page (h1 unique — jamais doublé par la barre). */
  title: React.ReactNode;
  /** Type d'information de l'en-tête mobile (absent sur le Dashboard). */
  typeIcon?: InformationType;
  /** Sous-titre / contexte sous le titre. */
  subtitle?: React.ReactNode;
  /** Petite ligne au-dessus du titre (variante hero : date du jour). */
  eyebrow?: React.ReactNode;
  /** Actions existantes de la page — rangée droite de la bannière desktop. */
  actions?: React.ReactNode;
  /** Actions visibles sur mobile — pilules blanches sous le sous-titre. */
  mobileActions?: React.ReactNode;
  /** Bloc de données du hero (revenu du mois) : carte marine sur mobile,
      panneau verre à droite sur desktop. */
  highlight?: React.ReactNode;
  /** page (défaut) : pages internes · hero : Tableau de bord. */
  variant?: "page" | "hero";
  /** Pendant le chargement : squelettes réservés (zéro décalage). */
  loading?: boolean;
  className?: string;
  /** Surcharge du sous-titre mobile (ex. `line-clamp-2`) — défaut : 1 ligne. */
  subtitleClassName?: string;
}) {
  const chrome = React.useContext(AppHeaderChromeContext);
  const setTitleScrolledAway = chrome?.setTitleScrolledAway;
  const isPreloadingNavigation = useIsPreloadingNavigation();
  const hero = variant === "hero";

  /* Pattern « large title » : la sentinelle est posée au bord inférieur
     du bloc titre ; sortie du haut du scrollport (`main`) => le grand
     titre n'est plus visible => fondu du titre dans la barre + filet.
     IntersectionObserver sur l'ancêtre scrollable — aucun écouteur scroll. */
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  React.useEffect(() => {
    // Une vue préchargée est invisible : elle ne doit pas piloter le titre
    // de la barre qui affiche encore la vue courante.
    if (isPreloadingNavigation) return;
    /* Chaque nouveau bloc titre remet la barre persistante à son état repos. */
    setTitleScrolledAway?.(false);
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const root = (el.closest("main") as HTMLElement | null) ?? null;
    const io = new IntersectionObserver(
      (entries) => setTitleScrolledAway?.(!entries[0]?.isIntersecting),
      { root, rootMargin: "0px", threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [isPreloadingNavigation, setTitleScrolledAway]);

  return (
    /* display: contents — le <header> reste le parent sémantique unique de
       (a) et (b), mais ne crée pas de boîte : la barre sticky n'est plus
       bornée par la hauteur du bloc titre et tient pendant toute la page. */
    <header className="contents">
      {/* La barre mobile persistante est rendue par la coque (`AppHeaderMobileBar`).
          Cette vue ne contient plus que son bloc titre, afin qu'un changement
          d'onglet ne démonte jamais le chrome visible. */}

      {/* ========== (b) Bloc titre ==========
          MOBILE — posé sur la SURFACE blanche (bg-ck-surface) et refermé
          par un filet bas --ck-line : la barre et le bloc titre forment
          un seul en-tête net, détaché du canevas. DESKTOP — inchangé :
          bannière dégradée, texte blanc, halo décoratif.
          Ordre des calques (peinture identique à l'ancienne bannière) :
          lueur radiale (desktop) < contenu (relative) < halo flou (desktop). */}
      <div
        className={cn(
          "dispatch-module-header relative overflow-hidden border-b border-border bg-surface-card lg:border-transparent lg:bg-transparent lg:dark:border-transparent lg:dark:bg-transparent",
          HEADER_TOKENS.bleed,
          HEADER_TOKENS.radius,
          HEADER_TOKENS.gradientDown,
          HEADER_TOKENS.gradientDiagonal,
          hero
            ? "pb-4 lg:grid lg:grid-cols-[1fr_auto] lg:items-start lg:gap-8 lg:px-6 lg:pt-6 lg:pb-4"
            : "flex flex-col px-4 pt-1 pb-4 lg:min-h-[104px] lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:px-6 lg:py-6",
          className,
        )}
      >


        {/* — Colonne texte — (relative : au-dessus de la lueur desktop) */}
        <div className={cn("relative min-w-0", hero && "px-4 pt-1 lg:p-0")}>
          {!hero && <ModuleOverline />}
          {hero && (eyebrow || loading) ? (
            <p
              className={cn(
                "h-eyebrow",
                HEADER_TOKENS.fgFaint,
              )}
            >
              {eyebrow}
            </p>
          ) : null}

          {typeIcon && !hero ? (
            <div className="flex min-w-0 items-center gap-3">
              <TypeIcon type={typeIcon} size={36} className="lg:hidden" />
              <h1
                className={cn(
                  "min-w-0 h-page text-text-title dark:text-ck-ink",
                  "text-[26px] leading-8 lg:h-page",
                )}
              >
                {title}
              </h1>
            </div>
          ) : (
            <h1
              className={cn(
                "h-page text-text-title dark:text-ck-ink",
                hero
                  ? "mt-0.5 h-page lg:mt-0"
                  : "h-page",
              )}
            >
              {title}
            </h1>
          )}

          {hero ? (
            /* Résumé : réserve exactement deux lignes AVANT/APRÈS chargement
               (zéro décalage) ; le squelette est posé dans ce réservoir. */
            <div className="mt-1.5">
              {loading ? (
                <div className="h-4 w-3/4 max-w-56 animate-pulse rounded bg-ck-line-strong lg:bg-ck-surface/10 motion-reduce:animate-none" />
              ) : (
                subtitle && (
                  <div
                    className={cn(
                      "line-clamp-2 text-[15px] leading-5 dark:text-sm lg:text-sm",
                      HEADER_TOKENS.fgMuted,
                    )}
                  >
                    {subtitle}
                  </div>
                )
              )}
            </div>
          ) : (
            subtitle && (
              <div
                className={cn(
                  // Lisibilité (clair) : sous-titre 15 px. Le sombre garde 14 px.
                  "mt-1 line-clamp-1 text-[15px] dark:text-sm lg:max-w-xl lg:text-sm lg:line-clamp-none",
                  HEADER_TOKENS.fgMuted,
                  subtitleClassName,
                )}
              >
                {subtitle}
              </div>
            )
          )}

          {/* Actions visibles sur mobile — pilules blanches sous le sous-titre.
              Les boutons existants des vues sont gardés (mêmes handlers) ;
              la rangée les présente en pilules `h-10 rounded-full bg-ck-surface
              border border-ck-line`. Les `!` neutralisent la règle non
              layerée de globals.css qui force le bleu des boutons marque. */}
          {mobileActions ? (
            <div
              className={cn(
                "mt-3 flex flex-wrap gap-2",
                "[&_button]:h-10 [&_button]:w-auto [&_button]:flex-none [&_button]:rounded-full [&_button]:border [&_button]:border-ck-line [&_button]:!bg-ck-surface [&_button]:!text-ck-ink [&_button]:hover:!bg-ck-hover [&_button]:active:!bg-ck-line/60",
                "dark:[&_button]:!bg-ck-surface dark:[&_button]:!border-ck-line dark:[&_button]:!text-ck-ink dark:[&_button]:hover:!bg-ck-hover",
              )}
            >
              {mobileActions}
            </div>
          ) : null}

        </div>

        {/* — Revenu du mois (hero) : carte marine mobile / panneau verre desktop —
            Mobile : UNE carte `mx-4 mt-4 rounded-3xl bg-brand-navy p-5`,
            halo radial sans blur en calque dédié (desktop : `lg:hidden`).
            Pas de mini-courbe des 30 derniers jours : aucune donnée
            journalière n'existe dans /api/dashboard — la courbe n'est
            ajoutée que si la donnée existe déjà. */}
        {hero && (highlight || loading || actions) ? (
          <div className="mx-4 mt-4 grid gap-3 lg:mx-0 lg:mt-0 lg:min-w-[264px] lg:gap-3">
          {actions ? (
            <div className="hidden flex-wrap justify-end gap-2 lg:flex">{actions}</div>
          ) : null}
          {/* Tuile métrique — surface blanche à filet, comme les cartes :
              le montant domine (28/600 tabulaire), l'étiquette et la
              variation restent secondaires. */}
          <div
            className={cn(
              "relative rounded-card border border-border bg-surface-card p-3.5",
              "shadow-hairline dark:bg-ck-surface dark:shadow-none",
            )}
          >
            <div className="relative">
              {loading ? (
                <div>
                  <div className="h-3 w-24 animate-pulse rounded bg-surface-subtle motion-reduce:animate-none" />
                  <div className="mt-2 h-8 w-40 animate-pulse rounded bg-surface-subtle motion-reduce:animate-none" />
                  <div className="mt-2 h-4 w-32 animate-pulse rounded bg-surface-subtle motion-reduce:animate-none" />
                </div>
              ) : (
                highlight
              )}
            </div>
          </div>
          </div>
        ) : null}

        {/* — Actions desktop (pages internes) : rangée droite — */}
        {!hero && actions ? (
          <div className="relative flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}

        {/* Sentinelle « large title » — bord inférieur du bloc titre. */}
        <div
          ref={sentinelRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px"
        />
      </div>
    </header>
  );
}

/* ------------------------------------------------------------
   <AppHeaderStat /> — donnée financière du hero (label + montant +
   variation), rendue dans la carte marine (mobile) et le panneau verre
   (desktop). Mêmes styles de texte sur mobile et desktop ; chiffres
   toujours tabulaires, une seule police (celle de l'app).
   ------------------------------------------------------------ */
export function AppHeaderStat({
  label,
  amount,
  delta,
  up,
  caption,
}: {
  /** Libellé (capitales, blanc/70 sur la carte marine). */
  label: React.ReactNode;
  /** Montant principal — 36 px mobile, 34 px desktop, extrabold, tabulaire. */
  amount: React.ReactNode;
  /** Variation (ex. « 12 % ») — badge pilule. */
  delta?: React.ReactNode;
  /** Sens de la variation : positive (émeraude) ou négative (neutre). */
  up?: boolean;
  /** Légende à droite du badge (ex. « vs mois dernier »). */
  caption?: React.ReactNode;
}) {
  return (
    <div>
      <p className="h-eyebrow">{label}</p>
      <p className="mt-1 text-[26px] font-semibold leading-8 tracking-[-0.02em] tabular-nums text-text-title dark:text-ck-ink">{amount}</p>
      {delta !== undefined || caption ? (
        <p className="mt-1.5 flex items-center gap-2 text-ck-meta leading-4 text-text-meta">
          {delta !== undefined ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-ck-meta font-semibold tabular-nums",
                up
                  ? "bg-success-soft text-success dark:bg-ck-success-soft dark:text-ck-success"
                  : "bg-danger-soft text-danger dark:bg-ck-danger-soft dark:text-ck-danger",
              )}
            >
              <AppIcon name={up ? "arrow-up-right" : "arrow-down-right"} size="sm" />
              {delta}
            </span>
          ) : null}
          {caption}
        </p>
      ) : null}
    </div>
  );
}

/* ============================================================
   PageHeaderBanner — ANCIENNE BANNIÈRE, conservée le temps de la
   migration progressive (phase 2 : Réservations, Calendrier, Clients,
   Factures, Maintenance…). Seul correctif appliqué : `!text-white` sur
   le titre — les règles non-layerées de globals.css écrasaient la
   couleur et affichaient le titre en noir sur le bleu. Ne pas faire
   évoluer ce bloc : les pages migrent vers <AppHeader />.
   ============================================================ */
export function PageHeaderBanner({
  title,
  typeIcon,
  subtitle,
  label,
  actions,
  aside,
  size = "compact",
  className,
  actionsClassName,
}: {
  /** Titre de la page (obligatoire). */
  title: React.ReactNode;
  typeIcon?: InformationType;
  /** Sous-titre / contexte sous le titre (optionnel). */
  subtitle?: React.ReactNode;
  /** Petit texte avec icône au-dessus du titre (optionnel). */
  label?: React.ReactNode;
  /** Boutons d'action existants de la page (optionnels). */
  actions?: React.ReactNode;
  /** Bloc de droite optionnel (carte de revenu du Tableau de bord). */
  aside?: React.ReactNode;
  /** `compact` : pages internes · `large` : Tableau de bord. */
  size?: "compact" | "large";
  className?: string;
  actionsClassName?: string;
}) {
  const large = size === "large";
  return (
    <div
      className={cn(
        "dispatch-module-banner relative overflow-hidden rounded-card border border-border bg-surface-card",
        large ? "p-6" : "p-5",
        className,
      )}
    >
      {/* Une seule colonne sur mobile, texte + actions côte à côte sur desktop. */}
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          {label ? (
            <div className="mb-2 inline-flex items-center gap-2 h-eyebrow">{label}</div>
          ) : <ModuleOverline />}
          <div className="flex min-w-0 items-center gap-3">
            {typeIcon && <TypeIcon type={typeIcon} size={36} className="lg:hidden" />}
            <h1 className={cn("min-w-0 h-page text-text-title dark:text-ck-ink", large && "lg:text-[26px]")}>
              {title}
            </h1>
          </div>
          {subtitle ? (
            <div className="mt-1.5 max-w-2xl text-ck-sm text-text-subtitle dark:text-ck-muted">
              {subtitle}
            </div>
          ) : null}
        </div>
        {actions || aside ? (
          <div className="flex min-w-0 shrink-0 flex-col gap-4 md:items-end">
            {aside}
            {actions ? (
              <div
                className={cn(
                  "flex w-full flex-wrap items-center gap-2 md:w-auto md:justify-end",
                  actionsClassName,
                )}
              >
                {actions}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ModuleOverline() {
  return (
    <span className="dispatch-module-label dispatch-label" aria-hidden="true">
      <span lang="fr">Espace de travail</span><span lang="ar">مساحة العمل</span>
    </span>
  );
}
