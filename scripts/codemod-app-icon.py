#!/usr/bin/env python3
"""
Codemod — remplace toutes les icônes Lucide des vues par <AppIcon />.

Usage: python3 scripts/codemod-app-icon.py [--apply] fichier...
"""
import re, sys, os, json

LUCIDE_TO_NAME = {
    "AlertCircle": "alert", "AlertTriangle": "warning", "Armchair": "seat",
    "ArrowDownRight": "arrow-down-right", "ArrowDownWideNarrow": "sort",
    "ArrowLeft": "arrow-left", "ArrowRight": "arrow-right", "ArrowUpRight": "arrow-up-right",
    "Ban": "blacklist", "Banknote": "cash", "Bell": "notification", "Building2": "company",
    "CalIcon": "calendar", "Calendar": "calendar", "CalendarCheck": "reservation",
    "CalendarClock": "deadline", "CalendarPlus": "calendar-add", "Camera": "camera",
    "Car": "vehicle", "CarFront": "vehicle", "Check": "check", "CheckCheck": "check-all",
    "CheckCircle2": "success", "ChevronDown": "chevron-down", "ChevronDownIcon": "chevron-down",
    "ChevronLeft": "chevron-left", "ChevronRight": "chevron-right", "ChevronUp": "chevron-up",
    "CircleDot": "available", "ClipboardCheck": "checklist-done", "ClipboardList": "checklist",
    "Clock": "clock", "Copy": "copy", "CopyCheck": "copy-done", "CreditCard": "payment",
    "Database": "database", "Disc": "tyre", "Disc3": "tyre", "DoorOpen": "door",
    "Download": "download", "Droplet": "fluid", "Droplets": "fluid", "Eraser": "erase",
    "ExternalLink": "external-link", "Eye": "view", "EyeOff": "hide",
    "FileCheck2": "document-signed", "FileLock2": "document-locked",
    "FilePlus2": "document-add", "FileQuestion": "document-missing",
    "FileSpreadsheet": "spreadsheet", "FileText": "document", "Filter": "filter",
    "FlaskConical": "adblue", "Fuel": "fuel", "Gauge": "mileage", "Gavel": "infraction",
    "Globe": "globe", "HardDrive": "backup", "HelpCircle": "help", "History": "history",
    "HistoryIcon": "history", "Inbox": "empty", "Info": "info", "KeyRound": "key",
    "Landmark": "bank", "Languages": "language", "LayoutDashboard": "dashboard",
    "Lightbulb": "idea", "Link2": "link", "Loader2": "loading", "LoaderCircle": "loading",
    "LockKeyhole": "lock", "LogIn": "login", "LogOut": "logout", "Mail": "mail",
    "MapPin": "location", "Menu": "menu", "Moon": "theme-dark", "PenLine": "signature",
    "Pencil": "edit", "Percent": "tax", "Phone": "phone", "Plus": "add", "Printer": "print",
    "Receipt": "receipt", "RectangleHorizontal": "plate", "RefreshCw": "refresh",
    "Save": "save", "Search": "search", "SearchX": "search-empty", "Send": "send",
    "Settings": "settings", "Settings2": "settings", "ShieldAlert": "attention",
    "ShieldCheck": "security", "Sparkles": "new", "Square": "square",
    "SquareParking": "parking", "Sun": "theme-light", "Tags": "tags", "TrafficCone": "cone",
    "Trash2": "delete", "TrendingDown": "trend-down", "TrendingUp": "trend-up",
    "Unlock": "unlock", "Upload": "upload", "User": "client", "UserCheck": "client-verified",
    "UserCog": "client-settings", "Users": "clients", "Wallet": "wallet", "Wand2": "magic",
    "Weight": "weight", "Wrench": "maintenance", "X": "close", "XCircle": "error",
}

SIZE_FOR_H = {
    "h-2": "sm", "h-2.5": "sm", "h-3": "sm", "h-3.5": "sm", "h-4": "sm",
    "h-[18px]": "md", "h-5": "md", "h-6": "lg", "h-7": "lg",
    "h-8": "xl", "h-9": "xl", "h-10": "xl", "h-11": "xl", "h-12": "xl",
    "h-14": "xl", "h-16": "xl", "h-20": "xl", "h-24": "xl",
}

TONE_FOR_CLASS = {
    "text-muted-foreground": "neutral", "text-n400": "neutral", "text-n500": "neutral",
    "text-n600": "neutral", "text-n300": "neutral", "text-text-faint": "neutral",
    "text-text-subtitle": "neutral", "text-ink-mute": "neutral",
    "text-success": "success", "text-success/40": "success", "text-success-text": "success",
    "text-warning": "warning", "text-warning-strong": "warning", "text-amber": "warning",
    "text-info": "info", "text-info-text": "info",
    "text-danger": "danger", "text-destructive": "danger", "text-danger-text": "danger",
    "text-primary": "brand", "text-brand": "brand", "text-brand-text": "brand",
    "text-foreground": "current", "text-text-title": "current", "text-ink": "current",
    "text-current": "current", "text-inherit": "current",
}

SIZE_RE = re.compile(r"^(h|w|size)-(\[[^\]]+\]|[\d.]+)$")


def split_classes(lit):
    return [c for c in lit.split() if c]


def analyze_classlist(classes):
    """retourne (size, tone, reste)"""
    size = None
    tone = None
    rest = []
    for c in classes:
        if c in SIZE_FOR_H:
            size = SIZE_FOR_H[c]
            continue
        if SIZE_RE.match(c) and (c.startswith("h-") or c.startswith("w-") or c.startswith("size-")):
            # taille non répertoriée (w-*, h-* exotique) → on la laisse tomber
            # seulement si c'est la paire du h-* déjà consommé
            if c.startswith("w-") or c.startswith("size-"):
                continue
            rest.append(c)
            continue
        if c in TONE_FOR_CLASS:
            tone = TONE_FOR_CLASS[c]
            continue
        rest.append(c)
    return size, tone, rest


def parse_attrs(attr_src):
    """Découpe grossièrement les attributs JSX d'une balise auto-fermante."""
    attrs = []
    i = 0
    n = len(attr_src)
    while i < n:
        while i < n and attr_src[i].isspace():
            i += 1
        if i >= n:
            break
        m = re.match(r"[A-Za-z_][\w:\-\.]*", attr_src[i:])
        if not m:
            # spread {...props}
            if attr_src[i] == "{":
                depth = 0
                j = i
                while j < n:
                    if attr_src[j] == "{":
                        depth += 1
                    elif attr_src[j] == "}":
                        depth -= 1
                        if depth == 0:
                            j += 1
                            break
                    j += 1
                attrs.append(("__spread__", attr_src[i:j]))
                i = j
                continue
            i += 1
            continue
        key = m.group(0)
        i += len(key)
        while i < n and attr_src[i].isspace():
            i += 1
        if i < n and attr_src[i] == "=":
            i += 1
            while i < n and attr_src[i].isspace():
                i += 1
            if attr_src[i] == '"':
                j = attr_src.index('"', i + 1) + 1
                val = attr_src[i:j]
            elif attr_src[i] == "'":
                j = attr_src.index("'", i + 1) + 1
                val = attr_src[i:j]
            elif attr_src[i] == "{":
                depth = 0
                j = i
                while j < n:
                    if attr_src[j] == "{":
                        depth += 1
                    elif attr_src[j] == "}":
                        depth -= 1
                        if depth == 0:
                            j += 1
                            break
                    j += 1
                val = attr_src[i:j]
            else:
                m2 = re.match(r"\S+", attr_src[i:])
                val = m2.group(0)
                j = i + len(val)
            attrs.append((key, val))
            i = j
        else:
            attrs.append((key, None))
    return attrs


def find_tags(src, names):
    """Trouve les balises auto-fermantes <Name ... /> pour les noms donnés."""
    out = []
    for m in re.finditer(r"<(" + "|".join(re.escape(n) for n in sorted(names, key=len, reverse=True)) + r")(?=[\s/>])", src):
        start = m.start()
        name = m.group(1)
        i = m.end()
        depth = 0
        instr = None
        while i < len(src):
            ch = src[i]
            if instr:
                if ch == instr:
                    instr = None
                elif ch == "\\":
                    i += 1
            elif ch in "\"'":
                instr = ch
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
            elif depth == 0 and ch == ">":
                selfclose = src[i - 1] == "/"
                attr_end = i - 1 if selfclose else i
                out.append((start, i + 1, name, src[m.end():attr_end], selfclose))
                break
            i += 1
    return out


def process(path, apply=False):
    src = open(path, encoding="utf-8").read()
    imports = list(re.finditer(r"import\s*\{([^}]*)\}\s*from\s*[\"']lucide-react[\"'];?\n?", src))
    if not imports:
        return None
    names = {}
    for im in imports:
        for part in im.group(1).split(","):
            part = part.strip()
            if not part:
                continue
            if " as " in part:
                orig, local = [x.strip() for x in part.split(" as ")]
            else:
                orig = local = part
            if orig.startswith("type "):
                continue
            names[local] = orig

    tags = find_tags(src, list(names))
    replaced = 0
    warnings = []
    pieces = []
    last = 0
    for start, end, local, attr_src, selfclose in tags:
        orig = names[local]
        sem = LUCIDE_TO_NAME.get(orig)
        if sem is None:
            warnings.append(f"  !! pas de nom sémantique pour {orig} ({path})")
            continue
        attrs = parse_attrs(attr_src)
        size = None
        tone = None
        kept = []
        for key, val in attrs:
            if key == "className" and val:
                if val.startswith('"'):
                    classes = split_classes(val[1:-1])
                    size, tone, rest = analyze_classlist(classes)
                    if rest:
                        kept.append(('className', '"' + " ".join(rest) + '"'))
                elif val.startswith("{"):
                    # expression : on nettoie les littéraux de chaîne à l'intérieur
                    inner = val
                    found_size = [None]
                    found_tone = [None]

                    def clean(mm):
                        q = mm.group(1)
                        cl = split_classes(mm.group(2))
                        s2, t2, rest2 = analyze_classlist(cl)
                        if s2 and not found_size[0]:
                            found_size[0] = s2
                        if t2 and not found_tone[0]:
                            found_tone[0] = t2
                        return q + " ".join(rest2) + q

                    inner = re.sub(r"([\"'])([^\"']*)\1", clean, inner)
                    size = found_size[0]
                    tone = found_tone[0]
                    # nettoyage des chaînes devenues vides dans cn(...)
                    inner = re.sub(r'cn\(\s*""\s*,\s*', "cn(", inner)
                    inner = re.sub(r',\s*""\s*\)', ")", inner)
                    inner = re.sub(r"\s+", " ", inner)
                    if inner not in ('{""}', "{''}", "{cn()}"):
                        kept.append(("className", inner))
                    if re.search(r"text-(n\d|muted|success|warning|info|danger|destructive|primary|brand|foreground)", inner):
                        warnings.append(f"  ?? couleur conditionnelle restante dans {path}: {inner[:110]}")
                continue
            if key in ("size",):
                continue
            if key == "strokeWidth":
                continue
            kept.append((key, val))

        if size is None:
            size = "sm"
        parts = [f'name="{sem}"']
        if tone and tone != "current":
            parts.append(f'tone="{tone}"')
        parts.append(f'size="{size}"')
        for key, val in kept:
            if key == "__spread__":
                parts.append(val)
            elif val is None:
                parts.append(key)
            else:
                parts.append(f"{key}={val}")
        new = "<AppIcon " + " ".join(parts) + " />"
        pieces.append(src[last:start])
        pieces.append(new)
        last = end
        replaced += 1
    pieces.append(src[last:])
    out = "".join(pieces)

    # Références restantes aux identifiants Lucide (usages en tant que valeur)
    leftovers = {}
    body = re.sub(r"import\s*\{[^}]*\}\s*from\s*[\"']lucide-react[\"'];?\n?", "", out)
    for local in names:
        c = len(re.findall(r"\b" + re.escape(local) + r"\b", body))
        if c:
            leftovers[local] = c

    if not leftovers:
        out = re.sub(r"import\s*\{[^}]*\}\s*from\s*[\"']lucide-react[\"'];?\n?", "", out)
    else:
        keep = sorted(leftovers)
        newimp = "import { " + ", ".join(names[k] if names[k] == k else f"{names[k]} as {k}" for k in keep) + " } from \"lucide-react\";\n"
        first = True
        def repl(m):
            nonlocal first
            if first:
                first = False
                return newimp
            return ""
        out = re.sub(r"import\s*\{[^}]*\}\s*from\s*[\"']lucide-react[\"'];?\n?", repl, out)

    if replaced and "@/components/shared/app-icon" not in out:
        # insère l'import après le dernier import existant du haut de fichier
        m = list(re.finditer(r"^import .*?;\s*$", out, re.M))
        if m:
            idx = m[-1].end()
            out = out[:idx] + '\nimport { AppIcon } from "@/components/shared/app-icon";' + out[idx:]

    if apply and replaced:
        open(path, "w", encoding="utf-8").write(out)
    return replaced, leftovers, warnings


if __name__ == "__main__":
    args = sys.argv[1:]
    apply = "--apply" in args
    files = [a for a in args if not a.startswith("--")]
    total = 0
    for f in files:
        r = process(f, apply)
        if not r:
            continue
        replaced, leftovers, warnings = r
        total += replaced
        print(f"{replaced:4d}  {f}" + (f"   reste: {leftovers}" if leftovers else ""))
        for w in warnings:
            print(w)
    print("TOTAL remplacé:", total)
