import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import sharp from "sharp";
import { SESSION_COOKIE, signSessionToken } from "@/lib/session-token";

/**
 * Routes « profil personnel » : /api/profile, /api/profile/password,
 * /api/profile/avatar et /api/users/[id]/avatar.
 *
 * Prisma est simulé (aucune base n'est jointe pendant les tests), mais TOUT le
 * reste est réel : vérification du cookie signé, bcrypt, sharp, réponses HTTP.
 * On vérifie notamment qu'un utilisateur ne peut agir que sur SON compte et
 * que le mot de passe n'est jamais renvoyé.
 */

const { dbUser, logAction } = vi.hoisted(() => ({
  dbUser: { findUnique: vi.fn(), update: vi.fn() },
  logAction: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ db: { user: dbUser } }));
vi.mock("@/lib/audit", () => ({ logAction, logActionRaw: vi.fn() }));

import { GET as getProfile, PUT as putProfile } from "@/app/api/profile/route";
import { POST as postPassword } from "@/app/api/profile/password/route";
import { DELETE as deleteAvatar, POST as postAvatar } from "@/app/api/profile/avatar/route";
import { GET as getUserAvatar } from "@/app/api/users/[id]/avatar/route";

const CURRENT_PASSWORD = "Ancien2025!";

type Row = Record<string, unknown>;

let store: Row;
let other: Row;

function project(row: Row, select?: Record<string, boolean>) {
  if (!select) return { ...row };
  const out: Row = {};
  for (const [key, wanted] of Object.entries(select)) if (wanted) out[key] = row[key];
  return out;
}

beforeEach(async () => {
  store = {
    id: "usr_admin",
    email: "ahmed@ahmed-red-cars.ma",
    name: "Ahmed Bennani",
    password: await bcrypt.hash(CURRENT_PASSWORD, 10),
    role: "admin",
    agency: "Casablanca",
    active: true,
    avatarUrl: null,
    lastLoginAt: new Date("2026-09-30T08:00:00.000Z"),
    createdAt: new Date("2025-01-05T09:00:00.000Z"),
    updatedAt: new Date("2026-09-30T09:00:00.000Z"),
  };
  other = { ...store, id: "usr_agent", email: "zineb@ahmed-red-cars.ma", name: "Zineb El Fassi" };

  logAction.mockReset();
  dbUser.findUnique.mockReset();
  dbUser.update.mockReset();

  dbUser.findUnique.mockImplementation(async (args: any) => {
    const where = args?.where ?? {};
    let row: Row | null = null;
    if (where.id) row = where.id === store.id ? store : where.id === other.id ? other : null;
    else if (where.email)
      row = where.email === store.email ? store : where.email === other.email ? other : null;
    return row ? project(row, args?.select) : null;
  });

  dbUser.update.mockImplementation(async (args: any) => {
    Object.assign(store, args?.data ?? {});
    store.updatedAt = new Date();
    return project(store, args?.select);
  });
});

async function request(url: string, init: RequestInit & { anonymous?: boolean } = {}) {
  const headers = new Headers(init.headers);
  if (!init.anonymous) {
    headers.set("cookie", `${SESSION_COOKIE}=${await signSessionToken(String(store.id), "admin")}`);
  }
  return new NextRequest(new Request(`http://localhost${url}`, { ...init, headers }));
}

const json = (body: unknown, init: RequestInit = {}) => ({
  ...init,
  body: JSON.stringify(body),
  headers: { "Content-Type": "application/json" },
});

/* ------------------------------------------------------------------ */

describe("GET /api/profile", () => {
  it("refuse une requête sans session", async () => {
    const res = await getProfile(await request("/api/profile", { anonymous: true }));
    expect(res.status).toBe(401);
  });

  it("renvoie l'identité complète, sans mot de passe ni photo", async () => {
    const res = await getProfile(await request("/api/profile"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user).toMatchObject({
      id: "usr_admin",
      email: "ahmed@ahmed-red-cars.ma",
      name: "Ahmed Bennani",
      role: "admin",
      agency: "Casablanca",
    });
    expect(body.user.password).toBeUndefined();
    expect(body.user.avatarUrl).toBeUndefined();
    expect(body.hasAvatar).toBe(false);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
  });

  it("signale la présence d'une photo sans la transmettre", async () => {
    store.avatarUrl = "data:image/jpeg;base64,/9j/4AAQ";
    const body = await (await getProfile(await request("/api/profile"))).json();
    expect(body.hasAvatar).toBe(true);
    expect(JSON.stringify(body)).not.toContain("base64");
  });

  it("reste fonctionnelle tant que la colonne avatarUrl n'existe pas", async () => {
    dbUser.findUnique.mockImplementationOnce(async (args: any) => project(store, args?.select));
    dbUser.findUnique.mockImplementationOnce(async (args: any) => project(store, args?.select));
    dbUser.findUnique.mockImplementationOnce(async () => {
      throw Object.assign(new Error("column User.avatarUrl does not exist"), { code: "P2022" });
    });
    const res = await getProfile(await request("/api/profile"));
    expect(res.status).toBe(200);
    expect((await res.json()).hasAvatar).toBe(false);
  });
});

describe("PUT /api/profile", () => {
  it("refuse un nom vide et un e-mail invalide", async () => {
    const bad = await putProfile(
      await request("/api/profile", { method: "PUT", ...json({ name: " ", email: "a@b.ma" }) }),
    );
    expect(bad.status).toBe(400);

    const badEmail = await putProfile(
      await request("/api/profile", { method: "PUT", ...json({ name: "Ahmed", email: "pas-un-email" }) }),
    );
    expect(badEmail.status).toBe(400);
    expect((await badEmail.json()).error).toContain("e-mail");
  });

  it("enregistre le nom et l'e-mail normalisés", async () => {
    const res = await putProfile(
      await request("/api/profile", {
        method: "PUT",
        ...json({ name: "  Ahmed   Reda Bennani ", email: "  Ahmed.Reda@Agence.MA " }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.user.name).toBe("Ahmed Reda Bennani");
    expect(body.user.email).toBe("ahmed.reda@agence.ma");
    expect(store.name).toBe("Ahmed Reda Bennani");
    expect(logAction).toHaveBeenCalledTimes(1);
    expect(logAction.mock.calls[0][0].details).toContain("Profil personnel");
  });

  it("refuse un e-mail déjà utilisé par un autre compte", async () => {
    const res = await putProfile(
      await request("/api/profile", {
        method: "PUT",
        ...json({ name: "Ahmed Bennani", email: other.email }),
      }),
    );
    expect(res.status).toBe(409);
    expect(store.email).toBe("ahmed@ahmed-red-cars.ma");
  });

  it("n'accepte jamais un changement de rôle glissé dans le corps", async () => {
    await putProfile(
      await request("/api/profile", {
        method: "PUT",
        ...json({ name: "Ahmed Bennani", email: store.email, role: "admin", id: other.id }),
      }),
    );
    const [args] = dbUser.update.mock.calls[0] as [any];
    expect(args.where).toEqual({ id: "usr_admin" });
    expect(Object.keys(args.data)).toEqual(["name", "email"]);
  });
});

describe("POST /api/profile/password", () => {
  it("exige une session", async () => {
    const res = await postPassword(
      await request("/api/profile/password", {
        method: "POST",
        anonymous: true,
        ...json({ currentPassword: CURRENT_PASSWORD, newPassword: "Nouveau2026!" }),
      }),
    );
    expect(res.status).toBe(401);
  });

  it("refuse un mot de passe actuel incorrect", async () => {
    const res = await postPassword(
      await request("/api/profile/password", {
        method: "POST",
        ...json({ currentPassword: "mauvais", newPassword: "Nouveau2026!" }),
      }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Mot de passe actuel incorrect.");
    expect(dbUser.update).not.toHaveBeenCalled();
    // L'échec est tracé dans le journal d'audit.
    expect(logAction.mock.calls[0][0].details).toContain("Échec");
  });

  it("refuse un nouveau mot de passe trop court", async () => {
    const res = await postPassword(
      await request("/api/profile/password", {
        method: "POST",
        ...json({ currentPassword: CURRENT_PASSWORD, newPassword: "court" }),
      }),
    );
    expect(res.status).toBe(400);
    expect(dbUser.update).not.toHaveBeenCalled();
  });

  it("enregistre un hachage bcrypt vérifiable", async () => {
    const res = await postPassword(
      await request("/api/profile/password", {
        method: "POST",
        ...json({
          currentPassword: CURRENT_PASSWORD,
          newPassword: "Nouveau2026!",
          confirmPassword: "Nouveau2026!",
        }),
      }),
    );
    expect(res.status).toBe(200);
    const hash = String(store.password);
    expect(hash.startsWith("$2")).toBe(true);
    expect(await bcrypt.compare("Nouveau2026!", hash)).toBe(true);
    expect(await bcrypt.compare(CURRENT_PASSWORD, hash)).toBe(false);
  });
});

describe("Photo de profil", () => {
  async function samplePng() {
    return sharp({
      create: { width: 400, height: 250, channels: 3, background: { r: 200, g: 20, b: 30 } },
    })
      .png()
      .toBuffer();
  }

  it("refuse une requête sans image", async () => {
    const res = await postAvatar(
      await request("/api/profile/avatar", { method: "POST", ...json({}) }),
    );
    expect(res.status).toBe(400);
  });

  it("refuse un data URL qui n'est pas une image", async () => {
    const res = await postAvatar(
      await request("/api/profile/avatar", {
        method: "POST",
        ...json({ dataUrl: "data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==" }),
      }),
    );
    expect(res.status).toBe(415);
  });

  it("recadre en carré JPEG de 256 px et n'expose jamais la donnée", async () => {
    const png = await samplePng();
    const res = await postAvatar(
      await request("/api/profile/avatar", {
        method: "POST",
        ...json({ dataUrl: `data:image/png;base64,${png.toString("base64")}` }),
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.hasAvatar).toBe(true);
    expect(body.user.avatarUrl).toBeUndefined();

    const stored = String(store.avatarUrl);
    expect(stored.startsWith("data:image/jpeg;base64,")).toBe(true);
    const meta = await sharp(Buffer.from(stored.split(",")[1], "base64")).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width).toBe(256);
    expect(meta.height).toBe(256);
    // Une photo de profil reste minuscule (l'egress de l'API n'explose pas).
    expect(stored.length).toBeLessThan(200_000);
  });

  it("explique quoi faire tant que la colonne n'existe pas en base", async () => {
    const png = await samplePng();
    dbUser.update.mockRejectedValueOnce(
      Object.assign(new Error("The column `User.avatarUrl` does not exist"), { code: "P2022" }),
    );
    const res = await postAvatar(
      await request("/api/profile/avatar", {
        method: "POST",
        ...json({ dataUrl: `data:image/png;base64,${png.toString("base64")}` }),
      }),
    );
    expect(res.status).toBe(503);
    expect((await res.json()).error).toContain("db:push");
  });

  it("retire la photo", async () => {
    store.avatarUrl = "data:image/jpeg;base64,/9j/4AAQ";
    const res = await deleteAvatar(await request("/api/profile/avatar", { method: "DELETE" }));
    expect(res.status).toBe(200);
    expect((await res.json()).hasAvatar).toBe(false);
    expect(store.avatarUrl).toBeNull();
  });
});

describe("GET /api/users/[id]/avatar", () => {
  const params = (id: string) => ({ params: Promise.resolve({ id }) });

  it("exige une session", async () => {
    const res = await getUserAvatar(
      await request("/api/users/usr_admin/avatar", { anonymous: true }),
      params("usr_admin"),
    );
    expect(res.status).toBe(401);
  });

  it("répond 404 quand le compte n'a pas de photo", async () => {
    const res = await getUserAvatar(await request("/api/users/usr_admin/avatar"), params("usr_admin"));
    expect(res.status).toBe(404);
  });

  it("sert l'image en binaire avec un cache versionné", async () => {
    const png = await sharp({
      create: { width: 60, height: 60, channels: 3, background: { r: 10, g: 10, b: 10 } },
    })
      .jpeg()
      .toBuffer();
    store.avatarUrl = `data:image/jpeg;base64,${png.toString("base64")}`;

    const res = await getUserAvatar(
      await request("/api/users/usr_admin/avatar?v=1759230000000"),
      params("usr_admin"),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toContain("immutable");
    expect(Buffer.from(await res.arrayBuffer()).length).toBe(png.length);
  });

  it("ne casse pas l'affichage si la colonne n'existe pas encore", async () => {
    dbUser.findUnique.mockImplementationOnce(async (args: any) => project(store, args?.select));
    dbUser.findUnique.mockImplementationOnce(async () => {
      throw Object.assign(new Error("column User.avatarUrl does not exist"), { code: "P2022" });
    });
    const res = await getUserAvatar(await request("/api/users/usr_admin/avatar"), params("usr_admin"));
    expect(res.status).toBe(404);
  });
});
