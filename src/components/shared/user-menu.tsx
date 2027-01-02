"use client";

import { ChevronRight, EllipsisVertical, X } from "lucide-react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useI18n } from "@/lib/i18n";

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { toast } from "@/lib/sonner-util";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormSection } from "@/components/ui/form-section";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { avatarSrc } from "@/lib/avatar";
import { AvatarPhotoError, readAndCompressAvatar } from "@/lib/avatar-photo";
import {
  PASSWORD_MIN_LENGTH,
  initialsOf,
  normalizeEmailAddress,
  normalizeFullName,
  passwordStrength,
  validateNewPassword,
} from "@/lib/profile";
import { PERMISSIONS, type Role } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/format";
import { MOBILE_SHELL_QUERY, restoreNavigationAfterResize } from "@/lib/mobile-shell";

import { AppIcon } from "@/components/shared/app-icon";
import { HEADER_BAR_CONTROL } from "@/components/shared/app-header";

/**
 * Menu utilisateur du bandeau supérieur.
 *
 * Avant : l'avatar ouvrait un menu qui n'affichait QUE le nom et l'e-mail —
 * aucune action, et surtout aucun moyen de se déconnecter (la route
 * /api/auth/logout existait sans bouton pour l'appeler, session de 30 jours).
 *
 * Désormais le menu contient, dans cet ordre :
 *  1. l'identité (photo, nom, e-mail, rôle, agence, dernière connexion) ;
 *  2. « Mon profil » — nom, e-mail et photo modifiables par l'utilisateur ;
 *  3. « Changer le mot de passe » — avec vérification du mot de passe actuel.
 *
 * La coque fournit la confirmation et le traitement de la déconnexion.
 */

export interface MenuUser {
  id: string;
  email: string;
  name: string;
  role: string;
  agency: string;
  lastLoginAt?: string | null;
  createdAt?: string | null;
  /** Sert à versionner l'URL de la photo (cache navigateur). */
  updatedAt?: string | null;
}

/* ------------------------------------------------------------------ */
/* Photo de profil                                                     */
/* ------------------------------------------------------------------ */

// Une photo absente répond 404 : on mémorise l'URL pour ne pas la redemander
// à chaque montage du composant pendant la session.
const missingAvatars = new Set<string>();

export function UserAvatar({
  user,
  size = 36,
  src,
  className,
}: {
  user: Pick<MenuUser, "id" | "name" | "email"> & { updatedAt?: string | null };
  size?: number;
  /** Aperçu local (data URL) prioritaire sur la photo enregistrée. */
  src?: string | null;
  className?: string;
}) {
  const { t } = useI18n();
  const remote = user.id ? avatarSrc(user.id, user.updatedAt) : "";
  const effective = src || remote;
  // Pas d'effet de synchronisation : l'échec est dérivé au rendu, donc changer
  // de photo (nouvelle URL versionnée) réaffiche automatiquement l'image.
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);
  const showImage =
    !!effective && brokenSrc !== effective && !(!src && missingAvatars.has(effective));

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full bg-ck-ink font-bold uppercase text-ck-surface",
        className,
      )}
      style={{
        width: size,
        height: size,
        "--avatar-diameter": `${size}px`,
        fontSize: "max(var(--type-label-size), calc(var(--avatar-diameter) * var(--type-avatar-scale)))",
      } as CSSProperties}
      aria-hidden={false}
    >
      {showImage ? (
        <img
        width={size}
        height={size}
        src={effective}
          alt={user.name ? t("profile.photo_of").replace("{name}", `\u2068${user.name}\u2069`) : t("profile.photo")}
          className="h-full w-full object-cover"
          onError={() => {
            if (!src) missingAvatars.add(effective);
            setBrokenSrc(effective);
          }}
        />
      ) : (
        <span>{initialsOf(user.name, user.email)}</span>
      )}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Déconnexion                                                         */
/* ------------------------------------------------------------------ */

export async function postLogout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" });
  } catch {
    /* hors ligne : le cookie sera de toute façon invalidé côté serveur */
  }
}

const subscribeMobile = (notify: () => void) => {
  const media = window.matchMedia(MOBILE_SHELL_QUERY);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

/* ------------------------------------------------------------------ */
/* Menu utilisateur                                                    */
/* ------------------------------------------------------------------ */

export function UserMenu({
  user,
  onUserChange,
  onRequestSignOut,
  placement,
  compact = false,
  className,
  /**
   * Posé sur la barre du haut de l'en-tête (AppHeader, mobile) : avatar
   * seul, sans anneau coloré, sur fond transparent — le menu déroulant
   * reste strictement inchangé.
   */
  onBrand = false,
  mobilePreferences,
}: {
  user: MenuUser;
  /** Appelé après une modification du profil (rafraîchit le bandeau). */
  onUserChange?: (user: MenuUser) => void;
  onRequestSignOut?: (trigger: HTMLButtonElement | null) => void;
  placement?: "rail" | "mobile";
  compact?: boolean;
  className?: string;
  onBrand?: boolean;
  mobilePreferences?: ReactNode;
}) {
  const { t: trUi, lang } = useI18n();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const signingOut = useRef(false);
  const [open, setOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const isMobile = useSyncExternalStore(subscribeMobile, () => window.matchMedia(MOBILE_SHELL_QUERY).matches, () => false);

  useEffect(() => {
    if (placement !== "mobile") return;
    const media = window.matchMedia(MOBILE_SHELL_QUERY);
    const close = () => setOpen(false);
    media.addEventListener("change", close);
    return () => media.removeEventListener("change", close);
  }, [placement]);

  const perms = PERMISSIONS[user.role as Role];
  const label = perms ? trUi(`role.${user.role}`) : trUi("role.unknown");

  if (placement === "mobile" && isMobile) {
    return <>
      <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
        <DialogPrimitive.Trigger asChild><button ref={triggerRef} type="button" className="dispatch-account-trigger mobile-account-trigger" aria-label={`${trUi("profile.account")} : ${user.name}`}>
          <UserAvatar user={user} size={34} className="dispatch-account-avatar" />
        </button></DialogPrimitive.Trigger>
        <DialogPrimitive.Portal><DialogPrimitive.Overlay className="mobile-sheet-overlay" /><DialogPrimitive.Content
          dir={lang === "ar" ? "rtl" : "ltr"} aria-modal="true" className="mobile-sheet"
          onCloseAutoFocus={event => {
            if (signingOut.current) { signingOut.current = false; event.preventDefault(); onRequestSignOut?.(triggerRef.current); }
            else if (profileOpen || passwordOpen) event.preventDefault();
            else restoreNavigationAfterResize(event, triggerRef.current);
          }}>
          <div className="mobile-sheet-heading"><DialogPrimitive.Title>{lang === "fr" ? "Mon compte" : "حسابي"}</DialogPrimitive.Title><DialogPrimitive.Close className="mobile-sheet-close" aria-label={lang === "fr" ? "Fermer" : "إغلاق"}><X size={20} /></DialogPrimitive.Close></div>
          <DialogPrimitive.Description className="sr-only">{lang === "fr" ? "Compte et préférences" : "الحساب والتفضيلات"}</DialogPrimitive.Description>
          <div className="mobile-sheet-body">
            <div className="mobile-account-identity"><UserAvatar user={user} size={46} /><div><strong><bdi>{user.name}</bdi></strong><span>{label}{user.agency ? <> · <bdi>{user.agency}</bdi></> : null}</span></div></div>
            <section className="mobile-account-group"><h3>{lang === "fr" ? "Compte" : "الحساب"}</h3><div className="mobile-sheet-list">
              <button type="button" onClick={() => { setOpen(false); setProfileOpen(true); }}><AppIcon name="client-settings" size="md" tone="current" /><span>{trUi("ui.mon_profil")}</span><ChevronRight className="mobile-row-arrow" size={16} /></button>
              <button type="button" onClick={() => { setOpen(false); setPasswordOpen(true); }}><AppIcon name="key" size="md" tone="current" /><span>{trUi("ui.changer_le_mot_de_passe")}</span><ChevronRight className="mobile-row-arrow" size={16} /></button>
            </div></section>
            <section className="mobile-preferences"><h3>{lang === "fr" ? "Préférences" : "التفضيلات"}</h3><div className="mobile-sheet-list">{mobilePreferences}</div></section>
            {onRequestSignOut && <div className="mobile-sheet-list mobile-signout"><button type="button" className="mobile-account-logout" onClick={() => { signingOut.current = true; setOpen(false); }}><AppIcon name="logout" size="md" tone="current" /><span>{trUi("common.logout")}</span></button></div>}
          </div>
        </DialogPrimitive.Content></DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      {profileOpen && <ProfileDialog user={user} onClose={() => setProfileOpen(false)} onUserChange={onUserChange} />}
      {passwordOpen && <PasswordDialog onClose={() => setPasswordOpen(false)} />}
    </>;
  }

  const trigger = (
    <DropdownMenuTrigger asChild>
      <button
        ref={triggerRef}
        type="button"
        title={compact ? undefined : `${user.name} · ${label}`}
        aria-label={`${trUi("profile.account")} : \u2068${user.name || ""}\u2069 · ${label}`}
        className={cn(
          placement ? "dispatch-account-trigger" : onBrand
            ? cn("flex h-11 w-11 items-center justify-center rounded-full bg-transparent p-0 [&>div]:!hidden", HEADER_BAR_CONTROL)
            : "flex items-center gap-2 rounded-full bg-surface-card px-1.5 py-1 sm:px-2.5 sm:py-1.5",
          className,
        )}
      >
        <UserAvatar user={user} size={placement === "rail" ? 32 : 28} className={placement ? "dispatch-account-avatar" : undefined} />
        {placement === "rail" && !compact ? (
          <>
            <div className="dispatch-account-copy">
              <strong><bdi>{user.name}</bdi></strong>
              <small>{label}</small>
            </div>
            <EllipsisVertical size={16} aria-hidden="true" />
          </>
        ) : !placement && !onBrand && (
          <div className="hidden text-start lg:block">
            <p className="max-w-[130px] truncate text-xs font-semibold leading-tight"><bdi>{user.name}</bdi></p>
            <p className="max-w-[130px] truncate text-xs text-muted-foreground">{label}</p>
          </div>
        )}
      </button>
    </DropdownMenuTrigger>
  );

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen} dir={lang === "ar" ? "rtl" : "ltr"}>
        {placement === "rail" && compact ? (
          <Tooltip>
            <TooltipTrigger asChild>{trigger}</TooltipTrigger>
            <TooltipContent side={lang === "ar" ? "left" : "right"} sideOffset={10}>
              <bdi>{user.name}</bdi> · {label}
            </TooltipContent>
          </Tooltip>
        ) : trigger}
        <DropdownMenuContent align={placement === "rail" ? "start" : "end"}
          side={placement === "rail" ? (compact ? (lang === "ar" ? "left" : "right") : "top") : "bottom"}
          sideOffset={8} data-shell-account={placement} className="w-[19rem] max-w-[calc(100vw-16px)] p-0"
          onCloseAutoFocus={(event) => {
            if (!signingOut.current) return;
            signingOut.current = false;
            event.preventDefault();
            onRequestSignOut?.(triggerRef.current);
          }}>
          {/* 1 — Identité */}
          <div className="flex items-start gap-3 p-3">
            <UserAvatar user={user} size={46} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-tight"><bdi>{user.name || trUi("role.unknown")}</bdi></p>
              <p className="truncate text-xs text-muted-foreground"><bdi dir="ltr">{user.email || "—"}</bdi></p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <span
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-ck-micro font-semibold",
                    perms?.color || "bg-surface-field text-muted-foreground",
                  )}
                >
                  <AppIcon name="security" size="sm" />
                  {label}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-surface-field px-2 py-0.5 text-ck-micro font-medium text-muted-foreground">
                  <AppIcon name="company" size="sm" />
                  {user.agency || "Casablanca"}
                </span>
              </div>
            </div>
          </div>

          {user.lastLoginAt && (
            <p className="flex items-center gap-1.5 px-3 pb-2.5 text-ck-meta text-muted-foreground">
              <AppIcon name="clock" size="sm" />
              {trUi("ui.derniere_connexion_68e3d7")} {formatDateTime(user.lastLoginAt)}
            </p>
          )}

          <DropdownMenuSeparator className="my-0" />

          {/* 2 & 3 — Actions personnelles */}
          <div className="p-1">
            <DropdownMenuItem
              className="items-start gap-2.5 py-2"
              onSelect={() => {
                setOpen(false);
                setProfileOpen(true);
              }}
            >
              <AppIcon name="client-settings" size="sm" className="mt-0.5" />
              <span className="flex flex-col">
                <span className="text-ck-sm font-medium leading-tight">{trUi("ui.mon_profil")}</span>
                <span className="text-ck-meta text-muted-foreground">{trUi("ui.nom_e_mail_et_photo")}</span>
              </span>
            </DropdownMenuItem>

            <DropdownMenuItem
              className="items-start gap-2.5 py-2"
              onSelect={() => {
                setOpen(false);
                setPasswordOpen(true);
              }}
            >
              <AppIcon name="key" size="sm" className="mt-0.5" />
              <span className="flex flex-col">
                <span className="text-ck-sm font-medium leading-tight">{trUi("ui.changer_le_mot_de_passe")}</span>
                <span className="text-ck-meta text-muted-foreground">{trUi("ui.mot_de_passe_actuel_requis")}</span>
              </span>
            </DropdownMenuItem>
          </div>

          {onRequestSignOut && <>
            <DropdownMenuSeparator className="my-0" />
            <div className="p-1">
              <DropdownMenuItem className="gap-2.5 py-2" onSelect={() => { signingOut.current = true; }}>
                <AppIcon name="logout" size="sm" />
                {trUi("common.logout")}
              </DropdownMenuItem>
            </div>
          </>}
        </DropdownMenuContent>
      </DropdownMenu>

      {/* Montées à l'ouverture : leur état repart toujours propre, sans effet
          de réinitialisation. */}
      {profileOpen && (
        <ProfileDialog
          user={user}
          onClose={() => setProfileOpen(false)}
          onUserChange={onUserChange}
        />
      )}
      {passwordOpen && <PasswordDialog onClose={() => setPasswordOpen(false)} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Mon profil                                                          */
/* ------------------------------------------------------------------ */

function ProfileDialog({
  user,
  onClose,
  onUserChange,
}: {
  user: MenuUser;
  onClose: () => void;
  onUserChange?: (user: MenuUser) => void;
}) {
  const { t: trUi } = useI18n();
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [pendingPhoto, setPendingPhoto] = useState<string | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [hasPhoto, setHasPhoto] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const perms = PERMISSIONS[user.role as Role];

  // Le dialogue n'est monté qu'à l'ouverture : on part de la vérité serveur
  // (le compte a pu être modifié par un administrateur entre-temps).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/profile", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        if (data?.user) {
          setName(data.user.name || "");
          setEmail(data.user.email || "");
        }
        setHasPhoto(!!data?.hasAvatar);
      } catch {
        /* le formulaire reste utilisable avec les valeurs de la session */
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const pickPhoto = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await readAndCompressAvatar(file);
      setPendingPhoto(dataUrl);
      setRemovePhoto(false);
    } catch (e) {
      const message =
        e instanceof AvatarPhotoError ? e.message : "Impossible de lire cette image.";
      setError(message);
      toast.error(message);
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const cleanName = normalizeFullName(name);
    if (!cleanName.ok) {
      setError(cleanName.error);
      return;
    }
    const cleanEmail = normalizeEmailAddress(email);
    if (!cleanEmail.ok) {
      setError(cleanEmail.error);
      return;
    }

    const identityChanged =
      cleanName.value !== user.name || cleanEmail.value !== user.email.toLowerCase();
    if (!identityChanged && !pendingPhoto && !removePhoto) {
      onClose();
      return;
    }

    setSaving(true);
    let updated: MenuUser | null = null;
    try {
      if (identityChanged) {
        const res = await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ name: cleanName.value, email: cleanEmail.value }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const message = data?.error || "Impossible d'enregistrer vos modifications.";
          setError(message);
          toast.error(message);
          return;
        }
        updated = data.user as MenuUser;
      }

      // La photo est envoyée après l'identité : sa réponse porte l'`updatedAt`
      // le plus récent, donc l'URL versionnée de l'avatar est à jour.
      if (pendingPhoto) {
        const res = await fetch("/api/profile/avatar", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ dataUrl: pendingPhoto }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const message = data?.error || "Impossible d'enregistrer la photo.";
          setError(message);
          toast.error(message);
          if (updated) onUserChange?.(updated);
          return;
        }
        updated = (data.user as MenuUser) || updated;
        setHasPhoto(true);
      } else if (removePhoto) {
        const res = await fetch("/api/profile/avatar", {
          method: "DELETE",
          credentials: "include",
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const message = data?.error || "Impossible de retirer la photo.";
          setError(message);
          toast.error(message);
          if (updated) onUserChange?.(updated);
          return;
        }
        updated = (data.user as MenuUser) || updated;
        setHasPhoto(false);
      }

      if (updated) onUserChange?.(updated);
      toast.success(trUi("message.profil_mis_a_jour"));
      onClose();
    } catch {
      const message = "Connexion au serveur impossible. Réessayez.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const previewUser = {
    id: removePhoto && !pendingPhoto ? "" : user.id,
    name,
    email,
    updatedAt: user.updatedAt,
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent layout="sections" className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="client-settings" size="md" /> {trUi("ui.mon_profil")}
          </DialogTitle>
          <DialogDescription>
            Vos informations personnelles. Le rôle et l&apos;agence sont gérés par un administrateur.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} data-dialog-form="">
          <DialogBody className="space-y-4">
          <FormSection icon="user" title={{ fr: "Profil", ar: "الملف الشخصي" }}>
          {/* Photo */}
          <div className="flex items-center gap-4 rounded-card bg-surface-card p-3">
            <UserAvatar user={previewUser} src={pendingPhoto} size={72} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium">{trUi("ui.photo_de_profil")}</p>
              <p className="text-ck-meta leading-relaxed text-muted-foreground">
                {trUi("ui.jpg_png_ou_webp_recadree_automatiquement_en_carre")}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="gap-1.5"
                  onClick={() => fileRef.current?.click()}
                  disabled={saving}
                >
                  <AppIcon name="camera" size="sm" />
                  {pendingPhoto || hasPhoto ? "Changer" : "Ajouter une photo"}
                </Button>
                {(pendingPhoto || (hasPhoto && !removePhoto)) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="gap-1.5 text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => {
                      setPendingPhoto(null);
                      setRemovePhoto(hasPhoto);
                    }}
                    disabled={saving}
                  >
                    <AppIcon name="delete" size="sm" />
                    {trUi("ui.retirer")}
                  </Button>
                )}
              </div>
              {pendingPhoto && (
                <p className="mt-1.5 flex items-center gap-1 text-ck-meta font-medium text-success">
                  <AppIcon name="check" size="sm" /> Nouvelle photo prête — enregistrez pour l&apos;appliquer.
                </p>
              )}
              {removePhoto && !pendingPhoto && (
                <p className="mt-1.5 text-ck-meta font-medium text-destructive">
                  La photo sera retirée à l&apos;enregistrement.
                </p>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => pickPhoto(e.target.files?.[0])}
            />
          </div>

          {/* Identité */}
          <div className="space-y-1.5">
            <Label htmlFor="profile-name">{trUi("ui.nom_complet")}</Label>
            <Input
              id="profile-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ahmed Bennani"
              disabled={loading || saving}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="profile-email">{trUi("ui.e_mail_identifiant_de_connexion")}</Label>
            <Input
              id="profile-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ahmed@ahmed-red-cars.ma"
              disabled={loading || saving}
              required
            />
          </div>

          {/* Informations non modifiables */}
          <div className="grid grid-cols-2 gap-2 rounded-card bg-surface-card p-3 text-xs">
            <div>
              <p className="text-ck-micro font-semibold text-muted-foreground">{trUi("ui.role_a1fc96")}</p>
              <p className="mt-0.5 font-semibold">{perms ? trUi(`role.${user.role}`) : trUi("role.unknown")}</p>
            </div>
            <div>
              <p className="text-ck-micro font-semibold text-muted-foreground">{trUi("ui.agence")}</p>
              <p className="mt-0.5 font-semibold">{user.agency || "Casablanca"}</p>
            </div>
            {user.createdAt && (
              <div>
                <p className="text-ck-micro font-semibold text-muted-foreground">{trUi("ui.compte_cree_le")}</p>
                <p className="mt-0.5 font-medium text-muted-foreground">{formatDate(user.createdAt)}</p>
              </div>
            )}
            {user.lastLoginAt && (
              <div>
                <p className="text-ck-micro font-semibold text-muted-foreground">{trUi("ui.derniere_connexion_777925")}</p>
                <p className="mt-0.5 font-medium text-muted-foreground">{formatDateTime(user.lastLoginAt)}</p>
              </div>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-destructive/12 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          </FormSection>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {trUi("common.cancel")}
            </Button>
            <Button type="submit" disabled={saving || loading} className="gap-2">
              {saving ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="save" size="sm" />}
              {saving ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/* Changer le mot de passe                                             */
/* ------------------------------------------------------------------ */

function PasswordDialog({ onClose }: { onClose: () => void }) {
  const { t: trUi } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Monté seulement quand le dialogue s'ouvre : les champs repartent vides à
  // chaque fois (aucun mot de passe ne reste en mémoire après fermeture).
  const strength = passwordStrength(next);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    if (!current) {
      setError("Le mot de passe actuel est requis.");
      return;
    }
    const invalid = validateNewPassword(next, confirm, current);
    if (invalid) {
      setError(invalid);
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword: current, newPassword: next, confirmPassword: confirm }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const message = data?.error || "Impossible de changer le mot de passe.";
        setError(message);
        toast.error(message);
        return;
      }
      toast.success(trUi("message.mot_de_passe_modifie"), {
        description: "Utilisez-le à votre prochaine connexion.",
      });
      onClose();
    } catch {
      const message = "Connexion au serveur impossible. Réessayez.";
      setError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !saving) onClose(); }}>
      <DialogContent layout="sections" className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AppIcon name="key" size="md" /> {trUi("ui.changer_le_mot_de_passe")}
          </DialogTitle>
          <DialogDescription>
            Votre mot de passe actuel est demandé pour confirmer que c&apos;est bien vous.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} data-dialog-form="">
          <DialogBody className="space-y-4">
          <FormSection icon="key" title={{ fr: "Mot de passe", ar: "كلمة المرور" }}>
          <div className="space-y-1.5">
            <Label htmlFor="password-current">{trUi("ui.mot_de_passe_actuel")}</Label>
            <Input
              id="password-current"
              type={show ? "text" : "password"}
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              placeholder="••••••••"
              disabled={saving}
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="password-next">{trUi("ui.nouveau_mot_de_passe")}</Label>
              <button
                type="button"
                onClick={() => setShow((v) => !v)}
                aria-pressed={show}
                className="flex items-center gap-1 rounded-ck-xs text-ck-meta font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/45"
              >
                {show ? <AppIcon name="hide" size="sm" /> : <AppIcon name="view" size="sm" />}
                {show ? "Masquer" : "Afficher"}
              </button>
            </div>
            <Input
              id="password-next"
              type={show ? "text" : "password"}
              value={next}
              onChange={(e) => setNext(e.target.value)}
              autoComplete="new-password"
              placeholder="••••••••"
              disabled={saving}
              required
            />
            <div className="flex items-center gap-2 pt-0.5">
              <div className="flex h-1 flex-1 gap-1">
                {[1, 2, 3, 4].map((level) => (
                  <span
                    key={level}
                    className={cn(
                      "h-full flex-1 rounded-full transition-colors",
                      strength.score >= level ? strength.tone : "bg-surface-field",
                    )}
                  />
                ))}
              </div>
              <span className="w-16 text-end text-ck-meta font-medium text-muted-foreground">
                {strength.label}
              </span>
            </div>
            <p className="text-ck-meta text-muted-foreground">
              {PASSWORD_MIN_LENGTH} caractères minimum. Mélangez majuscules, chiffres et symboles.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password-confirm">{trUi("ui.confirmer_le_nouveau_mot_de_passe")}</Label>
            <Input
              id="password-confirm"
              type={show ? "text" : "password"}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              placeholder="••••••••"
              disabled={saving}
              required
            />
            {confirm && confirm !== next && (
              <p className="text-ck-meta font-medium text-destructive">
                {trUi("ui.la_confirmation_ne_correspond_pas")}
              </p>
            )}
          </div>

          {error && (
            <p className="rounded-xl bg-destructive/12 px-3 py-2 text-xs font-medium text-destructive">
              {error}
            </p>
          )}

          </FormSection>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              {trUi("common.cancel")}
            </Button>
            <Button type="submit" disabled={saving} className="gap-2">
              {saving ? <AppIcon name="loading" size="sm" className="animate-spin" /> : <AppIcon name="key" size="sm" />}
              {saving ? "Modification…" : "Modifier le mot de passe"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
