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
    color: "bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900",
    canView: ["dashboard", "vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit"],
    canEdit: ["vehicles", "reservations", "calendar", "invoices", "maintenance", "clients", "blacklist", "settings", "audit"],
    canDelete: true,
    canManageUsers: true,
    canAccessAccounting: true,
    canManageBlacklist: true,
  },
  agent: {
    label: "Agent d'agence",
    color: "bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300",
    canView: ["dashboard", "vehicles", "reservations", "maintenance", "clients", "blacklist"],
    canEdit: ["vehicles", "reservations", "maintenance", "clients", "blacklist"],
    canDelete: false,
    canManageUsers: false,
    canAccessAccounting: false,
    canManageBlacklist: true,
  },
  comptable: {
    label: "Comptable",
    color: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300",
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
