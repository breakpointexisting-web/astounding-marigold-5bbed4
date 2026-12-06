# Regénère les trois aperçus statiques de /cockpit (HTML SSR + CSS compilé,
# polices et images embarquées, aucun script).
# Prérequis : serveur de dev sur 0.0.0.0:3100, puis
#   curl -s localhost:3100/cockpit > /tmp/vj/page.html
#   curl -s localhost:3100/_next/static/chunks/src_app_000xau8._.css > /tmp/vj/live.css
# Usage : python3 preview/build_preview.py
import base64, re, pathlib, sys

root = pathlib.Path('/home/user/astounding-marigold-5bbed4')
page0 = pathlib.Path('/tmp/vj/page.html').read_text()
css0  = pathlib.Path('/tmp/vj/live.css').read_text()

def data_uri(p, mime):
    return f"data:{mime};base64," + base64.b64encode((root / p).read_bytes()).decode()

def build(css):
    fonts = root / 'src/app/fonts'
    def font_repl(m):
        clean = re.sub(r'\.[0-9a-z_]{8,}\.woff2$', '.woff2', m.group(1).split('/')[-1])
        f = fonts / clean
        return f'url("{data_uri_path(f)}")' if f.exists() else m.group(0)
    def data_uri_path(f):
        return "data:font/woff2;base64," + base64.b64encode(f.read_bytes()).decode()
    css = re.sub(r'url\("?(\.\./media/[^")]+\.woff2)"?\)', font_repl, css)
    for pub, mime in [('public/studio/tucson.webp','image/webp'), ('public/logo-agence.png','image/png')]:
        css = css.replace(f'url("{pub.replace("public","",1)}")', f'url("{data_uri(pub, mime)}")')
    return css

CSS = build(css0)

def assemble(html_class, dir_value, title_prefix, note):
    p = page0
    p = re.sub(r'<link rel="stylesheet" href="/_next/static/chunks/[^"]+"[^>]*/>',
               lambda m: '<style id="inlined">' + CSS + '</style>', p, count=1)
    p = re.sub(r'<script[^>]*>.*?</script>', '', p, flags=re.S)
    p = re.sub(r'<script[^>]*/>', '', p)
    p = re.sub(r'<link rel="preload"[^>]*/>', '', p)
    p = re.sub(r'<link rel="(?:manifest|shortcut icon|icon|apple-touch-icon)"[^>]*/>', '', p)
    p = p.replace('src="/studio/tucson.webp"', 'src="' + data_uri('public/studio/tucson.webp', 'image/webp') + '"')
    p = p.replace('src="/logo-agence.png"', 'src="' + data_uri('public/logo-agence.png', 'image/png') + '"')
    # theme edition
    p = p.replace('<html lang="fr" class="midnight bg-ck-bg text-ck-ink">',
                  f'<html lang="fr" class="{html_class} bg-ck-bg text-ck-ink">', 1)
    # RTL mirror (only the shell, never the LTR-isolated numbers/times)
    if dir_value == 'rtl':
        p = p.replace('<div dir="ltr" class="ck dispatch-shell">',
                      '<div dir="rtl" class="ck dispatch-shell">', 1)
    # fleet dial arcs (framer-motion SSR leaves them at 0 without JS)
    g = re.search(r'<g transform="rotate\(-90 50 50\)">(.*?)</g>', p, flags=re.S)
    circles = re.findall(r'<circle[^>]*>', g.group(1))
    starts = [float(re.search(r'stroke-dashoffset="-?([\d.]+)"', c).group(1)) for c in circles]
    perim = float(re.search(r'stroke-dasharray="0 ([\d.]+)"', circles[0]).group(1))
    body = g.group(1)
    for i, s in enumerate(starts):
        nxt = starts[i+1] if i + 1 < len(starts) else perim
        ln = nxt - s
        dash = max(0.0, ln - 3) if len(circles) > 1 else ln
        body = body.replace(circles[i], re.sub(
            r'stroke-dasharray="[^"]*"', f'stroke-dasharray="{dash:.4f} {perim:.4f}"', circles[i]), 1)
    p = p.replace(g.group(1), body)
    p = p.replace('<title>', f'<title>{title_prefix} — ', 1)
    return p

variants = [
    ('preview/index.html', 'midnight', 'ltr', 'APERÇU STATIQUE (Midnight)'),
    ('preview/signature.html', 'signature', 'ltr', 'APERÇU STATIQUE (Signature Light)'),
    ('preview/rtl.html', 'midnight', 'rtl', 'APERÇU STATIQUE (miroir RTL)'),
]
for name, cls, d, title in variants:
    out = root / name
    html = assemble(cls, d, title, name)
    out.write_text(html)
    print(name, round(len(html)/1024), 'KB', '| /_next:', len(re.findall(r'/_next/', html)), '| scripts:', len(re.findall(r'<script', html)))
