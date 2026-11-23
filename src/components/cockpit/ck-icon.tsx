"use client";

/* ============================================================
   ICÔNES — UNE famille (Lucide), UN poids de trait (1,5 px).
   ------------------------------------------------------------
   Même principe que le registre existant : aucune vue n'importe
   un composant d'icône, toutes passent par un NOM SÉMANTIQUE.
   Ce registre est autonome pour que le nouveau tableau de bord
   ne dépende d'aucune icône décorative héritée.
   ============================================================ */

import {
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Banknote,
  Bell,
  CalendarDays,
  CalendarClock,
  Car,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  CircleAlert,
  Clock,
  Command,
  FileText,
  Gauge,
  Gavel,
  Info,
  LayoutPanelLeft,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
  UserRound,
  Users,
  Wallet,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";

export const CK_ICONS = {
  /* Navigation */
  dashboard: LayoutPanelLeft,
  fleet: Car,
  bookings: CalendarDays,
  calendar: CalendarClock,
  clients: Users,
  blacklist: Ban,
  invoices: FileText,
  maintenance: Wrench,
  claims: ShieldAlert,
  infractions: Gavel,
  tasrih: ShieldAlert,
  settings: Settings,

  /* Actions */
  add: Plus,
  search: Search,
  command: Command,
  refresh: RefreshCw,
  close: X,
  more: MoreHorizontal,
  menu: Menu,
  collapse: PanelLeftClose,
  expand: PanelLeftOpen,
  logout: LogOut,
  phone: Phone,
  mail: Mail,
  message: MessageSquare,
  check: Check,

  /* Statuts */
  success: CheckCircle2,
  warning: TriangleAlert,
  danger: CircleAlert,
  attention: AlertTriangle,
  info: Info,
  pending: Clock,
  loading: Loader2,
  alert: AlertCircle,

  /* Contexte */
  money: Banknote,
  wallet: Wallet,
  user: UserRound,
  notification: Bell,
  trendUp: TrendingUp,
  trendDown: TrendingDown,
  arrowUpRight: ArrowUpRight,
  arrowDownRight: ArrowDownRight,
  arrowRight: ArrowRight,
  chevronRight: ChevronRight,
  chevronLeft: ChevronLeft,
  chevronDown: ChevronDown,
  chevronUp: ChevronUp,
  gauge: Gauge,
  themeLight: Sun,
  themeDark: Moon,
} as const satisfies Record<string, LucideIcon>;

export type CkIconName = keyof typeof CK_ICONS;

/** Trait unique : 1,5 px pour TOUT l'écran (jamais 1,75 ni 2). */
export const CK_STROKE = 1.5;

export function CkIcon({
  name,
  size = 16,
  className,
  label,
}: {
  name: CkIconName;
  size?: number;
  className?: string;
  label?: string;
}) {
  const Component = CK_ICONS[name];
  return (
    <Component
      width={size}
      height={size}
      strokeWidth={CK_STROKE}
      className={className ? `ck-icon ${className}` : "ck-icon"}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
      focusable="false"
    />
  );
}
