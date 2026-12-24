import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/session-token";
import { shouldOpenDemoPreview } from "@/lib/preview-access";

/**
 * Protection des pages **et des routes API** de l'application de gestion.
 *
 * Avant : le middleware laissait passer tout `/api/*` sans contrôle, et le
 * cookie de session était un simple base64 forgeable. Désormais :
 *   1. le jeton est vérifié (signature HMAC + expiration) ;
 *   2. les routes API sont protégées comme les pages ;
 *   3. les requêtes d'écriture (POST/PUT/PATCH/DELETE) sont refusées si elles
 *      proviennent d'une autre origine (protection CSRF).
 *
 * Seules restent publiques : la page /login et les routes d'authentification.
 */

// "/demo" est un aperçu de conception temporaire (données fictives, sans base
// de données) — à retirer de cette liste avant la mise en production.
const PUBLIC_PATHS = ["/login", "/demo", "/cockpit"];
// "/api/automation" : rapport quotidien automatisé — la route vérifie elle-même
// sa clé secrète (Authorization: Bearer), le middleware la laisse seulement passer.
const PUBLIC_API_PREFIXES = ["/api/auth/login", "/api/auth/logout", "/api/auth/me", "/api/automation"];

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Fichiers statiques servis depuis /public (images, polices, favicon…). */
const STATIC_FILE = /\.(png|jpe?g|svg|webp|gif|ico|txt|xml|webmanifest|woff2?|ttf|otf|pdf)$/i;

function isPublic(pathname: string): boolean {
  if (PUBLIC_API_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return true;
  }
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return true;
  }
  if (pathname.startsWith("/_next/")) return true;
  if (/^\/ocr\/(worker\.min\.js|pdf\.worker\.min\.mjs|tesseract-core(?:-simd|-relaxedsimd)?-lstm\.wasm\.js|(?:fra|ara)\.traineddata\.gz)$/.test(pathname)) return true;
  // Les assets du dossier public restent accessibles (y compris sur /login) ;
  // les routes API, elles, ne passent jamais par cette règle.
  if (!pathname.startsWith("/api/") && STATIC_FILE.test(pathname)) return true;
  return false;
}

/** Refuse les écritures cross-origin (CSRF) tout en acceptant les clients API sans Origin. */
function isCrossOriginWrite(request: NextRequest): boolean {
  if (!WRITE_METHODS.has(request.method)) return false;
  const origin = request.headers.get("origin");
  if (!origin) return false; // curl, tests, appels serveur : pas d'Origin → accepté
  try {
    // Derrière un proxy (Caddy, Netlify, Vercel…), `Host` peut être réécrit
    // en interne alors que le navigateur envoie l'hôte public dans Origin :
    // comparer AUSSI à X-Forwarded-Host, sinon TOUTES les écritures sont
    // refusées en 403 — et tous les compteurs semblent « figés ».
    const originHost = new URL(origin).host;
    const allowedHosts = new Set(
      [request.headers.get("host"), request.headers.get("x-forwarded-host")]
        .filter((h): h is string => Boolean(h))
        // X-Forwarded-Host peut contenir une liste « hôte1, hôte2 ».
        .flatMap((h) => h.split(",").map((x) => x.trim()))
    );
    return !allowedHosts.has(originHost);
  } catch {
    return true;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublic(pathname)) return NextResponse.next();

  if (isCrossOriginWrite(request)) {
    return NextResponse.json(
      { error: "Requête refusée : origine non autorisée." },
      { status: 403 }
    );
  }

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = await verifySessionToken(token);

  if (!session) {
    // Les routes API répondent en JSON, pas par une redirection HTML.
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        { error: "Authentification requise. Veuillez vous reconnecter." },
        { status: 401 }
      );
    }
    // En développement ou sur un déploiement Vercel preview, ouvrons directement
    // la démo fictive du Calendrier au lieu de bloquer l’aperçu sur /login.
    // La production conserve strictement la redirection vers /login.
    if (shouldOpenDemoPreview()) {
      const demoUrl = new URL("/demo", request.url);
      demoUrl.searchParams.set("tab", "calendar");
      const res = NextResponse.redirect(demoUrl);
      if (token) res.cookies.delete(SESSION_COOKIE);
      return res;
    }

    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    const res = NextResponse.redirect(loginUrl);
    // Nettoie un éventuel cookie invalide/expiré
    if (token) res.cookies.delete(SESSION_COOKIE);
    return res;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
