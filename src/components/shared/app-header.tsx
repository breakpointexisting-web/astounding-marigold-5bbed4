"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n";
import { AppIcon } from "@/components/shared/app-icon";

/* ============================================================
   <AppHeader /> — EN-TÊTE UNIQUE DE L'APPLICATION
   (ex-PageHeaderBanner, évolué en place — aucun second composant)
   ------------------------------------------------------------

   La barre mobile du haut (menu · recherche · cloche · avatar) et la
   bannière de page fusionnent en UN SEUL composant, posé au début du
   contenu qui défile (`main`).

   MOBILE (< lg) — une seule surface, bord à bord :
     (a) barre du haut : sticky top-0 z-30, h-14, aplat #0B1F4D —
         première couleur du dégradé du bloc titre, donc jonction
         invisible. Le titre de page y apparaît en fondu (150 ms,
         opacity) quand le grand titre sort de l'écran — pattern
         « large title » iOS, détecté par une sentinelle + un
         IntersectionObserver (JAMAIS d'écouteur scroll). Les contrôles
         (recherche · cloche · avatar) et l'ouverture du tiroir sont
         fournis par la coque via AppHeaderChromeProvider — les
         mêmes instances/handlers qu'avant.
     (b) bloc titre : dégradé adouci #0B1F4D → #14307F (deux arrêts
         seulement, sans l'arrivée saturée #1D4ED8), arrondi bas
         24 px, AUCUNE marge latérale, bordure ou ombre externe. Le
         bloc est « plein bord » : il annule le p-3 horizontal du
         conteneur (`-mx-3`, valeur portée par BLEED). Le bord haut, lui,
         est porté par la coque : `main` retire son padding-top sous lg
         (un `sticky` ne peut pas remonter au-dessus de son bloc
         conteneur avec une marge négative — cf. HEADER_TOKENS.bleedBar).
   Le <header> porteur est en `display: contents` : la barre sticky n'est
   plus limitée par la hauteur du bloc titre et reste collée pendant
   toute la page, tout en gardant (a) et (b) dans le même élément
   sémantique.

   DESKTOP (≥ lg) : la Navbar reste une barre séparée (page.tsx).
   AppHeader rend ici la bannière de page — même largeur que les cartes
   dessous, rounded-2xl, dégradé diagonal sur la même palette adoucie
   (#0B1F4D → #14307F), UN seul halo décoratif
   (desktop uniquement : pas de blur sur mobile).

   VARIANTES
     - variant="page" (défaut) : pages internes — titre + sous-titre,
       barre + bloc ≤ 128 px.
     - variant="hero" : Tableau de bord — eyebrow (date), salutation,
       résumé, puis revenu du mois sous un séparateur (plus de carte
       « Revenus du mois ») ; desktop : revenu dans un panneau verre à
       droite.

   CONTRASTE — le texte est TOUJOURS blanc ou blanc translucide ≥ 75 %.
   Cause du texte noir historique : des règles NON-layerées en fin de
   globals.css (« [data-slot="card-title"], h1… { color: #0F172A } » et
   « .font-extrabold, .h-data-1… { color: #0F172A } ») priment sur les
   utilitaires Tailwind layerés. Neutralisation LOCALE au composant avec
   `!text-white` (et non en modifiant la règle globale).
   ============================================================ */

/* ------------------------------------------------------------
   TOKENS — source unique des couleurs de l'en-tête.
   white/75 est le plancher des textes informatifs ; white/60 reste
   réservé aux éléments décoratifs (aucun ici).
   ------------------------------------------------------------ */
const HEADER_TOKENS = {
  /** Aplat de la barre du haut = première couleur du dégradé. */
  barBg: "bg-[#0B1F4D]",
  /** Dégradé vertical adouci du bloc titre (mobile) : deux arrêts, pas de
      passage par le bleu saturé #1D4ED8 — le bas reste profond (#14307F). */
  gradientDown: "bg-gradient-to-b from-[#0B1F4D] to-[#14307F]",
  /** Même palette, en diagonal, pour la bannière desktop. */
  gradientDiagonal:
    "lg:bg-gradient-to-br lg:from-[#0B1F4D] lg:to-[#14307F]",
  /**
   * Lueur décorative très discrète — DEUXIÈME `background-image` superposé
   * au dégradé, SANS blur (donc sans coût ni halo flou sur mobile).
   * `linear-gradient(var(--tw-gradient-stops))` reprend mot pour mot la
   * déclaration émise par les classes `bg-gradient-to-*` + `from-/to-`
   * ci-dessus : la lueur n'écrase donc pas le dégradé et suit sa direction
   * (verticale sous lg, diagonale au-delà) sans la dupliquer.
   */
  glowStyle: {
    backgroundImage:
      "radial-gradient(circle at 85% 0%, rgba(59,130,246,0.16), transparent 55%), linear-gradient(var(--tw-gradient-stops))",
  } as React.CSSProperties,
  /** Texte principal / secondaire / libellés (plancher white/75). */
  fg: "!text-white",
  fgSecondary: "!text-white/80",
  fgLabel: "!text-white/75",
  /** Plein bord mobile : annule le p-3 horizontal de la zone de contenu. */
  bleed: "-mx-3 lg:mx-0",
  /**
   * Barre mobile : plein bord horizontal (`-mx-3`) + jonction continue avec
   * le bloc titre (`-mb-4` = annulation du gap-4 du conteneur).
   * VOLONTAIREMENT SANS `-mt-*` : un élément `sticky` est borné par son bloc
   * conteneur (le padding-top de la zone de défilement). Une marge négative
   * haute ne remonterait donc pas la barre — elle ne ferait que décaler le
   * bloc titre de 12 px SOUS la barre (haut du texte rogné) tout en laissant
   * une bande claire au-dessus. Le bord haut est porté par la coque :
   * `main` retire son padding-top sous lg (cf. page.tsx).
   */
  bleedBar: "-mx-3 -mb-4 lg:hidden",
  /** Arrondis : bas de bloc 24 px (mobile), carte 16 px (desktop). */
  radius: "rounded-b-[24px] lg:rounded-2xl",
  /** Anneaux de focus clavier. */
  focusOnBrand: "focus-visible:ring-2 focus-visible:ring-white/70",
} as const;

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

const AppHeaderChromeContext = React.createContext<AppHeaderChrome | null>(
  null,
);

export function AppHeaderChromeProvider({
  value,
  children,
}: {
  value: AppHeaderChrome;
  children: React.ReactNode;
}) {
  return (
    <AppHeaderChromeContext.Provider value={value}>
      {children}
    </AppHeaderChromeContext.Provider>
  );
}

export function AppHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  mobileActions,
  highlight,
  variant = "page",
  loading = false,
  className,
}: {
  /** Titre de la page (h1 unique — jamais doublé par la barre). */
  title: React.ReactNode;
  /** Sous-titre / contexte sous le titre. */
  subtitle?: React.ReactNode;
  /** Petite ligne au-dessus du titre (variante hero : date du jour). */
  eyebrow?: React.ReactNode;
  /** Actions existantes de la page — rangée droite de la bannière desktop. */
  actions?: React.ReactNode;
  /** Actions visibles sur mobile — pilules sous le sous-titre (48 px de
      plus : à ne passer que si la page en affichait déjà). */
  mobileActions?: React.ReactNode;
  /** Bloc de données du hero (revenu du mois) : sous le séparateur sur
      mobile, panneau verre à droite sur desktop. */
  highlight?: React.ReactNode;
  /** page (défaut) : pages internes · hero : Tableau de bord. */
  variant?: "page" | "hero";
  /** Pendant le chargement : squelettes réservés (zéro décalage). */
  loading?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const chrome = React.useContext(AppHeaderChromeContext);
  const hero = variant === "hero";

  /* Pattern « large title » : la sentinelle est posée au bord inférieur
     du bloc titre ; sortie du haut du scrollport (`main`) => le grand
     titre n'est plus visible => fondu du titre dans la barre + hairline.
     IntersectionObserver sur l'ancêtre scrollable — aucun écouteur scroll. */
  const sentinelRef = React.useRef<HTMLDivElement | null>(null);
  const [titleScrolledAway, setTitleScrolledAway] = React.useState(false);
  React.useEffect(() => {
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const root = (el.closest("main") as HTMLElement | null) ?? null;
    const io = new IntersectionObserver(
      (entries) => setTitleScrolledAway(!entries[0]?.isIntersecting),
      { root, rootMargin: "0px", threshold: 0 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    /* display: contents — le <header> reste le parent sémantique unique de
       (a) et (b), mais ne crée pas de boîte : la barre sticky n'est plus
       bornée par la hauteur du bloc titre et tient pendant toute la page. */
    <header className="contents">
      {/* ========== (a) Barre du haut — mobile uniquement ==========
          Aplat #0B1F4D = première couleur du dégradé : jonction invisible.
          `-mb-4` neutralise le gap-4 du conteneur (PageShell migré) pour
          une surface continue — le bloc titre commence donc exactement au
          bord bas de la barre, sans chevauchement. Aucune marge négative
          haute : le bord haut vient du `padding-top` retiré sur `main`. */}
      {chrome ? (
        <div
          className={cn(
            "sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]",
            HEADER_TOKENS.barBg,
            HEADER_TOKENS.bleedBar,
            titleScrolledAway && "shadow-[0_1px_0_rgba(255,255,255,0.08)]",
          )}
        >
          <div className="flex h-14 items-center gap-1 px-2">
            <button
              type="button"
              onClick={chrome.onMenu}
              aria-label={t("nav.more")}
              className={cn(
                "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white transition-colors hover:bg-white/10 active:bg-white/15 focus-visible:outline-none",
                HEADER_TOKENS.focusOnBrand,
              )}
            >
              <AppIcon name="menu" size="md" />
            </button>

            {/* Titre en fondu — masqué tant que le grand titre est à l'écran. */}
            <p
              aria-hidden={!titleScrolledAway}
              className={cn(
                "min-w-0 flex-1 truncate text-[15px] font-semibold tracking-tight text-white transition-opacity duration-150 motion-reduce:transition-none",
                titleScrolledAway ? "opacity-100" : "opacity-0",
              )}
            >
              {chrome.title}
            </p>

            <div className="flex shrink-0 items-center gap-1">
              {chrome.controls}
            </div>
          </div>

          {/* Champ de recherche mobile (fourni par la coque) — recouvre la barre. */}
          {chrome.overlay}
        </div>
      ) : null}

      {/* ========== (b) Bloc titre — la surface dégradée ==========
          Le `style` superpose la lueur radiale au dégradé porté par les
          classes ci-dessous (cf. HEADER_TOKENS.glowStyle) : mêmes deux
          variantes (hero et page), aucun blur, aucune boîte ajoutée. */}
      <div
        style={HEADER_TOKENS.glowStyle}
        className={cn(
          "relative overflow-hidden",
          HEADER_TOKENS.bleed,
          HEADER_TOKENS.radius,
          HEADER_TOKENS.gradientDown,
          HEADER_TOKENS.gradientDiagonal,
          hero
            ? "px-4 pb-4 pt-1 lg:grid lg:grid-cols-[1fr_auto] lg:items-center lg:gap-8 lg:p-8"
            : "flex flex-col px-4 pb-3 pt-1 lg:min-h-[112px] lg:flex-row lg:items-center lg:justify-between lg:gap-6 lg:px-8 lg:py-6",
          className,
        )}
      >
        {/* Halo décoratif unique — desktop uniquement (blur hors mobile). */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 hidden h-64 w-64 rounded-full bg-white/10 blur-3xl lg:block"
        />

        {/* — Colonne texte — */}
        <div className="min-w-0">
          {hero && (eyebrow || loading) ? (
            <p
              className={cn(
                "text-xs font-semibold uppercase tracking-wide",
                HEADER_TOKENS.fgLabel,
              )}
            >
              {eyebrow}
            </p>
          ) : null}

          <h1
            className={cn(
              "font-bold tracking-tight",
              HEADER_TOKENS.fg,
              /* Mobile : 26/32. Desktop : bannière 24/28, hero inchangé. */
              hero
                ? "mt-0.5 text-[26px] leading-8 lg:mt-0"
                : "text-[26px] leading-8 lg:text-2xl lg:leading-7",
            )}
          >
            {title}
          </h1>

          {hero ? (
            /* Résumé : réserve exactement deux lignes AVANT/APRÈS chargement
               (zéro décalage) ; le squelette h-4 est posé dans ce réservoir.
               Le line-clamp est posé sur l'élément qui PORTE le texte. */
            <div className="mt-1 min-h-10 lg:mt-1">
              {loading ? (
                <div className="h-4 w-3/4 max-w-56 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
              ) : (
                subtitle && (
                  <div
                    className={cn(
                      "line-clamp-2 text-sm leading-5",
                      HEADER_TOKENS.fgSecondary,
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
                  "mt-1 line-clamp-1 text-sm lg:max-w-xl lg:line-clamp-none",
                  HEADER_TOKENS.fgSecondary,
                )}
              >
                {subtitle}
              </div>
            )
          )}

          {/* Actions visibles sur mobile — pilules sous le sous-titre.
              Aucune page migrée n'en avait : rien n'est ajouté. */}
          {mobileActions ? (
            <div className="mt-3 flex flex-wrap gap-2">{mobileActions}</div>
          ) : null}

          {/* Actions du hero — desktop uniquement (sous le résumé). */}
          {hero && actions ? (
            <div className="mt-4 hidden flex-wrap items-center gap-2 lg:flex">
              {actions}
            </div>
          ) : null}
        </div>

        {/* — Revenu du mois (hero) : séparateur mobile / panneau verre desktop — */}
        {hero && (highlight || loading) ? (
          <div className="mt-4 border-t border-white/10 pt-4 lg:mt-0 lg:min-w-[280px] lg:rounded-2xl lg:border lg:border-white/15 lg:bg-white/10 lg:p-5">
            {loading ? (
              <div>
                <div className="h-4 w-28 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
                <div className="mt-1 h-[34px] w-44 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
                <div className="mt-1.5 h-5 w-36 animate-pulse rounded bg-white/10 motion-reduce:animate-none" />
              </div>
            ) : (
              highlight
            )}
          </div>
        ) : null}

        {/* — Actions desktop (pages internes) : rangée droite — */}
        {!hero && actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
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
   variation). Mêmes styles de texte sur mobile et desktop ; chiffres
   toujours tabulaires, une seule police (celle de l'app).
   ------------------------------------------------------------ */
export function AppHeaderStat({
  label,
  amount,
  delta,
  up,
  caption,
}: {
  /** Libellé (white/75, capitales). */
  label: React.ReactNode;
  /** Montant principal — 34 px, extrabold, tabulaire. */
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
      <p
        className={cn(
          "text-xs font-semibold uppercase tracking-wider",
          HEADER_TOKENS.fgLabel,
        )}
      >
        {label}
      </p>
      <p className="mt-1 text-[34px] font-extrabold leading-none tabular-nums !text-white">
        {amount}
      </p>
      {delta !== undefined || caption ? (
        <p
          className={cn(
            "mt-1.5 flex items-center gap-2 text-xs",
            HEADER_TOKENS.fgLabel,
          )}
        >
          {delta !== undefined ? (
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                up
                  ? "bg-emerald-400/15 !text-emerald-300 ring-1 ring-emerald-300/30"
                  : "bg-white/10 !text-white/85 ring-1 ring-white/20",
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
        "relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0C2560] via-[#154396] to-[#1A4EBE] text-white shadow-sm",
        large ? "p-6 md:p-10" : "p-5 md:p-8",
        "dark:border-white/10 dark:from-[#0C2560] dark:via-[#154396] dark:to-[#1A4EBE]",
        className,
      )}
    >
      {/* Lueur décorative — purement visuelle, jamais interactive. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -left-20 h-56 w-56 rounded-full bg-white/15 blur-3xl"
      />
      {/* Une seule colonne sur mobile, texte + actions côte à côte sur desktop. */}
      <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0 flex-1">
          {label ? (
            <div className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-white/90">
              {label}
            </div>
          ) : null}
          <h1
            className={cn(
              "font-extrabold tracking-tight !text-white",
              large ? "text-3xl md:text-5xl" : "text-2xl md:text-3xl",
            )}
          >
            {title}
          </h1>
          {subtitle ? (
            <div className="mt-2 max-w-2xl text-sm font-medium !text-white/80 md:text-base [&_.h-ref]:!text-white/60 [&_.h-subtitle-data]:!text-white">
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
