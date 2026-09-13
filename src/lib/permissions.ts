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
    color: "bg-primary text-primary-foreground",
    canView: ["dashboard", "vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit"],
    canEdit: ["vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit"],
    canDelete: true,
    canManageUsers: true,
    canAccessAccounting: true,
    canManageBlacklist: true,
  },
  agent: {
    label: "Agent d'agence",
    color: "bg-info/10 text-info",
    canView: ["dashboard", "vehicles", "reservations", "maintenance", "clients", "blacklist"],
    canEdit: ["vehicles", "reservations", "maintenance", "clients", "blacklist"],
    canDelete: false,
    canManageUsers: false,
    canAccessAccounting: false,
    canManageBlacklist: true,
  },
  comptable: {
    label: "Comptable",
    color: "bg-success/10 text-success",
    canView: ["dashboard", "invoices", "clients"],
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
