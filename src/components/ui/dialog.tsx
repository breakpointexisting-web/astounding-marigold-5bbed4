"use client"

import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { XIcon } from "lucide-react"

import { cn } from "@/lib/utils"
import { getMotionDurations, MOTION_EASE } from "@/lib/motion-durations"

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root data-slot="dialog" {...props} />
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger data-slot="dialog-trigger" {...props} />
}

function DialogPortal({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Portal>) {
  return <DialogPrimitive.Portal data-slot="dialog-portal" {...props} />
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close data-slot="dialog-close" {...props} />
}

function DialogOverlay({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot="dialog-overlay"
      className={cn(
        "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 fixed inset-0 z-50 bg-overlay duration-[var(--ck-dur-2)] [--tw-ease:var(--ck-ease)]",
        className
      )}
      {...props}
    />
  )
}

function DialogContent({
  className,
  children,
  showCloseButton = true,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean
}) {
  // Feuille du bas (< 640 px) : fermeture au glissement vers le bas.
  // Le déclencheur est un <DialogPrimitive.Close> masqué, cliqué
  // programmatiquement — Radix propage alors onOpenChange(false),
  // exactement comme le bouton de fermeture visible.
  const contentRef = React.useRef<HTMLDivElement>(null)
  const closeRef = React.useRef<HTMLButtonElement>(null)
  const drag = React.useRef({ startY: 0, dy: 0, active: false })

  const onTouchStart = (e: React.TouchEvent) => {
    if (typeof window !== "undefined" && window.innerWidth >= 640) return
    const el = contentRef.current
    if (!el || el.scrollTop > 4) return
    drag.current = { startY: e.touches[0].clientY, dy: 0, active: true }
  }
  const onTouchMove = (e: React.TouchEvent) => {
    if (!drag.current.active) return
    drag.current.dy = e.touches[0].clientY - drag.current.startY
    const el = contentRef.current
    if (el && drag.current.dy > 0) {
      el.style.transition = "none"
      el.style.transform = `translateY(${drag.current.dy}px)`
    }
  }
  const onTouchEnd = () => {
    if (!drag.current.active) return
    drag.current.active = false
    const el = contentRef.current
    if (el) {
      el.style.transition = `transform ${getMotionDurations().base * 1000}ms cubic-bezier(${MOTION_EASE.join(", ")})`
      el.style.transform = ""
    }
    if (drag.current.dy > 90) closeRef.current?.click()
  }

  return (
    <DialogPortal data-slot="dialog-portal">
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={contentRef}
        data-slot="dialog-content"
        className={cn(
          "bg-surface-overlay text-foreground data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-card p-4 shadow-(--shadow-popover) duration-[var(--ck-dur-2)] [--tw-ease:var(--ck-ease)] sm:p-6 sm:max-w-lg",
          className
        )}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        {...props}
      >
        <DialogPrimitive.Close
          ref={closeRef}
          aria-hidden="true"
          tabIndex={-1}
          className="pointer-events-none absolute h-px w-px overflow-hidden"
        />
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot="dialog-close"
            className="focus-visible:ring-2 focus-visible:ring-ring/60 absolute top-4 end-4 rounded-full p-3 text-text-subtitle opacity-80 transition-colors hover:bg-surface-card-hover hover:opacity-100 focus-visible:outline-hidden disabled:pointer-events-none max-sm:p-3.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4"
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2 text-center sm:text-left", className)}
      {...props}
    />
  )
}

function DialogFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
        className
      )}
      {...props}
    />
  )
}

function DialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot="dialog-title"
      className={cn("text-lg leading-none font-semibold", className)}
      {...props}
    />
  )
}

function DialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot="dialog-description"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  )
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
}
