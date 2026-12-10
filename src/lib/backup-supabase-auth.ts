/** Only the Auth server can validate the Supabase access token; never trust a decoded JWT alone. */
export class BackupIdentityError extends Error {
  constructor(public readonly code: "AUTH_CONFIG" | "AUTH_INVALID" | "AUTH_AGENCY" | "AUTH_NETWORK") {
    super(code);
  }
}

export type VerifiedClaims = { sub: string; role: "atlas_backup_readonly"; atlas_admin_id: string; atlas_agency: string };

export async function authenticateBackupIdentity(
  credentials: { email: string; password: string },
  admin: { id: string; agency: string },
): Promise<VerifiedClaims> {
  const { SUPABASE_URL: base, SUPABASE_ANON_KEY: key, BACKUP_SUPABASE_UID: expected } = process.env;
  if (!base || !key || !expected || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(expected)) {
    throw new BackupIdentityError("AUTH_CONFIG");
  }
  const expectedId = expected.toLowerCase();
  let url: URL;
  try { url = new URL(base); } catch { throw new BackupIdentityError("AUTH_CONFIG"); }
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw new BackupIdentityError("AUTH_CONFIG");
  }
  if (!credentials.email || !credentials.password || credentials.email.length > 320 || credentials.password.length > 1024) {
    throw new BackupIdentityError("AUTH_INVALID");
  }
  const headers = { apikey: key, "Content-Type": "application/json" };
  let response: Response;
  try {
    response = await fetch(new URL("/auth/v1/token?grant_type=password", url), {
      method: "POST", headers, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      body: JSON.stringify(credentials),
    });
  } catch { throw new BackupIdentityError("AUTH_NETWORK"); }
  if (!response.ok) throw new BackupIdentityError(response.status >= 500 ? "AUTH_NETWORK" : "AUTH_INVALID");
  const payload: unknown = await response.json().catch(() => null);
  const token = payload && typeof payload === "object" && "access_token" in payload ? payload.access_token : null;
  if (typeof token !== "string" || token.length > 16384) throw new BackupIdentityError("AUTH_INVALID");

  let userResponse: Response;
  try {
    userResponse = await fetch(new URL("/auth/v1/user", url), {
      headers: { apikey: key, Authorization: "Bearer " + token },
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
    });
  } catch { throw new BackupIdentityError("AUTH_NETWORK"); }
  if (!userResponse.ok) throw new BackupIdentityError(userResponse.status >= 500 ? "AUTH_NETWORK" : "AUTH_INVALID");
  const user: unknown = await userResponse.json().catch(() => null);
  if (!user || typeof user !== "object" || !("id" in user) || user.id !== expectedId ||
      !("email_confirmed_at" in user) || typeof user.email_confirmed_at !== "string") {
    throw new BackupIdentityError("AUTH_INVALID");
  }
  let decoded: unknown;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) throw new Error("invalid token");
    decoded = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch { throw new BackupIdentityError("AUTH_INVALID"); }
  if (!decoded || typeof decoded !== "object" || !("sub" in decoded) || decoded.sub !== expectedId ||
      !("role" in decoded) || decoded.role !== "atlas_backup_readonly" ||
      !("atlas_agency" in decoded) || decoded.atlas_agency !== admin.agency ||
      !("atlas_admin_id" in decoded) || decoded.atlas_admin_id !== admin.id) {
    throw new BackupIdentityError("AUTH_AGENCY");
  }
  return { sub: expectedId, role: "atlas_backup_readonly", atlas_admin_id: admin.id, atlas_agency: admin.agency };
}
