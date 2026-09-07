import { db } from "@/lib/db";
import { cookies } from "next/headers";

interface LogActionParams {
  action: string;       // create | update | delete | login | logout | sign | backup | status_change
  entity: string;       // vehicle | reservation | client | invoice | maintenance | user | settings | inspection | contract
  entityId?: string;
  entityLabel?: string;
  details?: string;
}

// Récupère l'utilisateur connecté depuis le cookie + DB
async function getCurrentUser() {
  const cookieStore = await cookies();
  const token = cookieStore.get("atlas-session")?.value;
  if (!token) return null;
  try {
    const decoded = Buffer.from(token, "base64").toString("utf-8");
    const [userId] = decoded.split(":");
    if (!userId) return null;
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, name: true },
    });
    return user;
  } catch {
    return null;
  }
}

// Log une action dans le journal d'audit
export async function logAction(params: LogActionParams) {
  try {
    const user = await getCurrentUser();
    await db.auditLog.create({
      data: {
        userId: user?.id || null,
        userEmail: user?.email || null,
        userName: user?.name || null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId || null,
        entityLabel: params.entityLabel || null,
        details: params.details || null,
      },
    });
  } catch (e) {
    // Ne pas bloquer l'opération principale si le log échoue
    console.error("Audit log error:", e);
  }
}

// Version sans utilisateur (pour login/logout où on n'a pas encore le cookie)
export async function logActionRaw(params: LogActionParams, userEmail?: string, userName?: string) {
  try {
    await db.auditLog.create({
      data: {
        userEmail: userEmail || null,
        userName: userName || null,
        action: params.action,
        entity: params.entity,
        entityId: params.entityId || null,
        entityLabel: params.entityLabel || null,
        details: params.details || null,
      },
    });
  } catch (e) {
    console.error("Audit log error:", e);
  }
}
