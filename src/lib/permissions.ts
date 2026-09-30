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
    canView: ["dashboard", "vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit", "infractions", "tasrih"],
    canEdit: ["vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit", "infractions", "tasrih"],
    canDelete: true,
    canManageUsers: true,
    canAccessAccounting: true,
    canManageBlacklist: true,
  },
  agent: {
    label: "Agent d'agence",
    color: "bg-info/10 text-info",
    canView: ["dashboard", "vehicles", "reservations", "maintenance", "clients", "blacklist", "infractions", "tasrih"],
    canEdit: ["vehicles", "reservations", "maintenance", "clients", "blacklist", "infractions", "tasrih"],
    canDelete: false,
    canManageUsers: false,
    canAccessAccounting: false,
    canManageBlacklist: true,
  },
  comptable: {
    label: "Comptable",
    color: "bg-violet-tint text-violet",
    canView: ["dashboard", "invoices", "clients", "infractions", "tasrih"], // lecture + enregistrement des paiements (via canInfraction)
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
