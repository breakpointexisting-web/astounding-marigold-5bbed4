import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Protège toutes les pages sauf /login et les routes techniques.
// Vérifie la présence du cookie "atlas-session" posé par
// POST /api/auth/login (src/app/api/auth/login/route.ts).
const PUBLIC_PATHS = ["/login"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

    if (
        PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/")) ||
            pathname.startsWith("/api/") ||
                pathname.startsWith("/_next/") ||
                    pathname === "/favicon.ico"
                      ) {
                          return NextResponse.next();
                            }

                              const session = request.cookies.get("atlas-session");

                                if (!session) {
                                    const loginUrl = new URL("/login", request.url);
                                        loginUrl.searchParams.set("from", pathname);
                                            return NextResponse.redirect(loginUrl);
                                              }

                                                return NextResponse.next();
                                                }

                                                export const config = {
                                                  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
                                                  };