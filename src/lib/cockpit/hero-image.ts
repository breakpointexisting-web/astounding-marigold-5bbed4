/* ============================================================
   PHOTO DU BANDEAU D'ACCUEIL — un seul endroit à modifier
   ------------------------------------------------------------
   1. Déposez votre photo dans `public/cockpit/hero/`
      (WebP ou JPEG, format paysage, 1600 × 600 px environ,
      véhicule placé sur la moitié droite).
   2. Renseignez dans `.env` (et dans Vercel) :
        NEXT_PUBLIC_DASHBOARD_HERO_IMAGE="/cockpit/hero/ma-flotte.webp"
        NEXT_PUBLIC_DASHBOARD_HERO_IMAGE_DARK="/cockpit/hero/ma-flotte-nuit.webp"   (facultatif)
   3. Relancez l'application.

   Sans variable, ou si le fichier est introuvable, le bandeau passe
   en version compacte sans photo.
   ============================================================ */
export interface HeroImage { light: string; dark?: string }

const light = process.env.NEXT_PUBLIC_DASHBOARD_HERO_IMAGE?.trim();
const dark = process.env.NEXT_PUBLIC_DASHBOARD_HERO_IMAGE_DARK?.trim();

export const HERO_IMAGE: HeroImage | null = light ? { light, dark: dark || undefined } : null;
