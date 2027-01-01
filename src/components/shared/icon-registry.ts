/* ============================================================
   REGISTRE D'ICÔNES — « même concept = même icône partout »
   ------------------------------------------------------------
   Seul endroit du projet qui importe `lucide-react`.
   Les composants n'utilisent QUE des noms sémantiques
   (`<AppIcon name="maintenance" />`), jamais un composant Lucide.

   Pour changer la bibliothèque d'icônes, il suffit de réécrire
   ce fichier : aucune vue n'est touchée.
   ============================================================ */

import {
  AlertCircle, AlertTriangle, Armchair, ArrowDownRight, ArrowDownWideNarrow,
  ArrowLeft, ArrowRight, ArrowUpRight, Ban, Banknote, Bell, Building2,
  Calendar, CalendarCheck, CalendarClock, CalendarPlus, Camera, Car, Check,
  CheckCheck, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ChevronUp,
  CircleAlert, CircleDot, ClipboardCheck, ClipboardList, Clock, Command, Copy, CopyCheck, CreditCard,
  Database, Disc, Disc3, DoorOpen, Download, Droplets, Eraser, ExternalLink, Eye,
  EyeOff, FileCheck2, FileLock2, FilePlus2, FileQuestion, FileSpreadsheet,
  FileText, Filter, FlaskConical, Fuel, Gauge, Gavel, Globe, HardDrive,
  HelpCircle, History, Image as ImageIcon, Inbox, Info, KeyRound, Landmark,
  Languages, LayoutDashboard, Lightbulb, Link2, Loader2, LockKeyhole, LogIn,
  LogOut, Mail, MapPin, Menu, MessageCircle, Minus, Moon, MoreHorizontal,
  PanelLeft, PanelLeftClose, PanelLeftOpen, PenLine, Pencil, Percent, Phone, Plus, Printer, Receipt,
  RectangleHorizontal, RefreshCw, Save, Search, SearchX, Send, Settings,
  ShieldAlert, ShieldCheck, Sparkles, Square, SquareParking, Sun, Tags,
  TrafficCone, TrendingDown, TrendingUp, Trash2, Unlock, Upload, User, UserRound,
  UserCheck, UserCog, Users, Wallet, Wand2, Weight, Wrench, X, XCircle,
  type LucideIcon,
} from "lucide-react";

/**
 * Table canonique concept → pictogramme.
 * Un concept métier n'apparaît qu'UNE fois (ex. « maintenance » est
 * toujours la clé à molette, partout dans l'application).
 */
export const ICON_REGISTRY = {
  /* ---------- Navigation principale ---------- */
  dashboard: LayoutDashboard,
  fleet: Car,
  vehicle: Car,
  reservation: CalendarCheck,
  calendar: Calendar,
  clients: Users,
  client: User,
  user: UserRound,
  blacklist: Ban,
  invoice: FileText,
  maintenance: Wrench,
  infraction: Gavel,
  tasrih: ShieldAlert,
  "tasrih-menu": FileCheck2,
  claims: ShieldAlert,
  settings: Settings,
  audit: History,
  menu: Menu,
  panel: PanelLeft,
  "panel-close": PanelLeftClose,
  "panel-open": PanelLeftOpen,
  command: Command,
  more: MoreHorizontal,

  /* ---------- Actions ---------- */
  add: Plus,
  remove: Minus,
  edit: Pencil,
  delete: Trash2,
  save: Save,
  close: X,
  search: Search,
  "search-empty": SearchX,
  filter: Filter,
  sort: ArrowDownWideNarrow,
  refresh: RefreshCw,
  copy: Copy,
  "copy-done": CopyCheck,
  download: Download,
  upload: Upload,
  print: Printer,
  send: Send,
  "external-link": ExternalLink,
  link: Link2,
  view: Eye,
  hide: EyeOff,
  camera: Camera,
  erase: Eraser,
  magic: Wand2,
  login: LogIn,
  logout: LogOut,

  /* ---------- États & retours ---------- */
  success: CheckCircle2,
  danger: CircleAlert,
  check: Check,
  "check-all": CheckCheck,
  error: XCircle,
  warning: AlertTriangle,
  alert: AlertCircle,
  info: Info,
  help: HelpCircle,
  pending: Clock,
  loading: Loader2,
  empty: Inbox,
  idea: Lightbulb,
  new: Sparkles,
  available: CircleDot,
  attention: ShieldAlert,
  security: ShieldCheck,

  /* ---------- Direction ---------- */
  "chevron-right": ChevronRight,
  "chevron-left": ChevronLeft,
  "chevron-up": ChevronUp,
  "chevron-down": ChevronDown,
  "arrow-right": ArrowRight,
  "arrow-left": ArrowLeft,
  "arrow-up-right": ArrowUpRight,
  "arrow-down-right": ArrowDownRight,
  "trend-up": TrendingUp,
  "trend-down": TrendingDown,

  /* ---------- Temps ---------- */
  clock: Clock,
  deadline: CalendarClock,
  "calendar-add": CalendarPlus,
  history: History,

  /* ---------- Finance ---------- */
  payment: CreditCard,
  cash: Banknote,
  wallet: Wallet,
  bank: Landmark,
  receipt: Receipt,
  tax: Percent,

  /* ---------- Documents ---------- */
  document: FileText,
  "document-signed": FileCheck2,
  "document-add": FilePlus2,
  "document-locked": FileLock2,
  "document-missing": FileQuestion,
  spreadsheet: FileSpreadsheet,
  checklist: ClipboardList,
  "checklist-done": ClipboardCheck,
  signature: PenLine,
  tags: Tags,
  image: ImageIcon,

  /* ---------- Identité & contact ---------- */
  "client-verified": UserCheck,
  "client-settings": UserCog,
  company: Building2,
  phone: Phone,
  whatsapp: MessageCircle,
  mail: Mail,
  location: MapPin,
  globe: Globe,
  language: Languages,

  /* ---------- Sécurité ---------- */
  key: KeyRound,
  lock: LockKeyhole,
  unlock: Unlock,
  notification: Bell,

  /* ---------- Technique véhicule ---------- */
  fuel: Fuel,
  mileage: Gauge,
  seat: Armchair,
  door: DoorOpen,
  tyre: Disc,
  brakes: Disc3,
  fluid: Droplets,
  adblue: FlaskConical,
  weight: Weight,
  parking: SquareParking,
  cone: TrafficCone,
  plate: RectangleHorizontal,
  square: Square,

  /* ---------- Système ---------- */
  database: Database,
  backup: HardDrive,
  "theme-light": Sun,
  "theme-dark": Moon,
} as const satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof ICON_REGISTRY;

export function getIconComponent(name: AppIconName): LucideIcon {
  return ICON_REGISTRY[name];
}
