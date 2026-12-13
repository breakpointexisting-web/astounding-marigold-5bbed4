// Définition des permissions par rôle
export type Role = "admin" | "agent" | "comptable";

export const PERMISSIONS: Record<Role, {
  label: string;
  color: string;
  canView: string[];
  canEdit: string[];
  canDelete: boolean;
  canManageUsers: boolean;
  canAccessAccounting: boolean;
  canManageBlacklist: boolean;
}> = {
  admin: {
    label: "Administrateur",
    color: "bg-secondary text-secondary-foreground",
    canView: ["dashboard", "vehicles", "reservations", "calendar", "invoices", "profitability", "maintenance", "clients", "blacklist", "settings", "audit", "infractions", "tasrih", "sinistres"],
    canEdit: ["vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit", "infractions", "tasrih", "sinistres"],
    canDelete: true,
    canManageUsers: true,
    canAccessAccounting: true,
    canManageBlacklist: true,
  },
  agent: {
    label: "Agent d'agence",
    color: "bg-info/10 text-info",
    canView: ["dashboard", "vehicles", "reservations", "maintenance", "clients", "blacklist", "infractions", "tasrih", "sinistres"],
    canEdit: ["vehicles", "reservations", "maintenance", "clients", "blacklist", "infractions", "tasrih", "sinistres"],
    canDelete: false,
    canManageUsers: false,
    canAccessAccounting: false,
    canManageBlacklist: true,
  },
  comptable: {
    label: "Comptable",
    color: "bg-violet-tint text-violet",
    canView: ["dashboard", "invoices", "profitability", "clients", "infractions", "tasrih", "sinistres"], // lecture + enregistrement des paiements (via canInfraction)
    canEdit: ["invoices"],
    canDelete: false,
    canManageUsers: false,
    canAccessAccounting: true,
    canManageBlacklist: false,
  },
};

export function canAccess(role: string, view: string): boolean {
  const perms = PERMISSIONS[role as Role];
  if (!perms) return false;
  return perms.canView.includes(view);
}

/**
 * Droit d'ÉCRITURE sur une vue. Pendant longtemps seules les vues côté client
 * filtraient les actions ; les routes API qui écrivent (déclaration de
 * sinistre…) doivent pouvoir faire le même contrôle côté serveur.
 */
export function canModify(role: string, view: string): boolean {
  const perms = PERMISSIONS[role as Role];
  if (!perms) return false;
  return perms.canEdit.includes(view);
}
