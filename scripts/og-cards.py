"""
og-cards.py: draw the link-preview card for every page.

When a page is shared on LinkedIn, X, Slack or WhatsApp, the platform shows
the image named in the page's og:image tag. Each project, article and the
About page gets its own 1200x630 card in the site's style: its label, its
title and its one-line summary, set in the site's own fonts.

`npm run build` decides what every card should say and writes the list to
scripts/og-cards.json; this script draws whichever cards are missing into
assets/og/ and removes ones no page uses any more. A card's filename carries
a hash of its text, so a page whose title changes points at a card that does
not exist yet, and falls back to the generic assets/og-card.jpg, until this
is run again. A shared link never shows stale text.

    npm run build && python3 scripts/og-cards.py && npm run build

(The second build picks up the new cards.) The fonts live in scripts/fonts,
under the SIL Open Font License. They are used only here, are not deployed,
and are kept out of git; check_fonts() prints where to download them.
"""
import json, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.path.join(ROOT, "scripts", "fonts")
OUT = os.path.join(ROOT, "assets", "og")
W, H = 1200, 630
PAD = 72

def rgb(h): h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))
INK1, INK3, INK5 = rgb("101112"), rgb("1f2023"), rgb("303237")
TEXT12, TEXT10, TEXT8 = rgb("e6e8ec"), rgb("9ca0a8"), rgb("7d8189")
TEAL9 = rgb("8be9f7")
GRADIENT = [rgb("16a34a"), rgb("06b6d4"), rgb("2563eb")]   # the brand gradient, --hr-gradient

FONT_FILES = {
    "PlusJakartaSans[wght].ttf": "https://github.com/google/fonts/raw/main/ofl/plusjakartasans/PlusJakartaSans%5Bwght%5D.ttf",
    "IBMPlexMono-Regular.ttf": "https://github.com/google/fonts/raw/main/ofl/ibmplexmono/IBMPlexMono-Regular.ttf",
    "IBMPlexMono-Medium.ttf": "https://github.com/google/fonts/raw/main/ofl/ibmplexmono/IBMPlexMono-Medium.ttf",
}

def check_fonts():
    """The fonts are kept out of git (the repo is public, and the Open Font
    License asks for its text to travel with redistributed copies), so a
    fresh checkout has to fetch them once."""
    missing = [f for f in FONT_FILES if not os.path.exists(os.path.join(FONTS, f))]
    if missing:
        sys.exit("Missing fonts in scripts/fonts/. Download them from Google Fonts' repository:\n" +
                 "\n".join(f'  curl -L -o "scripts/fonts/{f}" "{FONT_FILES[f]}"' for f in missing))

def jakarta(size, weight):
    f = ImageFont.truetype(os.path.join(FONTS, "PlusJakartaSans[wght].ttf"), size)
    f.set_variation_by_axes([weight])
    return f

def mono(size, medium=False):
    return ImageFont.truetype(os.path.join(FONTS, "IBMPlexMono-Medium.ttf" if medium else "IBMPlexMono-Regular.ttf"), size)

def tracked(draw, xy, text, font, fill, tracking):
    """Text with letter-spacing, as the site sets its mono labels."""
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += font.getlength(ch) + tracking
    return x

def wrap(text, font, width, max_lines):
    words, lines, line = text.split(), [], ""
    for w in words:
        trial = (line + " " + w).strip()
        if font.getlength(trial) <= width: line = trial
        else:
            if line: lines.append(line)
            line = w
    if line: lines.append(line)
    if len(lines) > max_lines:
        lines = lines[:max_lines]
        last = lines[-1]
        while font.getlength(last + "…") > width and " " in last: last = last.rsplit(" ", 1)[0]
        lines[-1] = last.rstrip(",.;:—–-") + "…"
    return lines

def gradient_bar(img, x0, y0, x1, y1):
    bar = Image.new("RGB", (x1 - x0, y1 - y0))
    px = bar.load()
    for x in range(bar.width):
        t = x / max(1, bar.width - 1)
        a, b, u = (GRADIENT[0], GRADIENT[1], t * 2) if t < 0.5 else (GRADIENT[1], GRADIENT[2], (t - 0.5) * 2)
        c = tuple(int(a[i] + (b[i] - a[i]) * u) for i in range(3))
        for y in range(bar.height): px[x, y] = c
    img.paste(bar, (x0, y0))

def card(entry, path):
    img = Image.new("RGB", (W, H), INK1)
    d = ImageDraw.Draw(img)
    text_right = W - PAD

    # the About card carries the portrait on the right, faded into the ground
    if entry.get("portrait"):
        p = Image.open(os.path.join(ROOT, entry["portrait"].lstrip("/"))).convert("RGB")
        ph = H; pw = int(p.width * ph / p.height)
        p = p.resize((pw, ph), Image.LANCZOS)
        fade = Image.linear_gradient("L").rotate(90, expand=True).resize((pw, ph))   # 255 at left -> 0 at right
        fade = fade.point(lambda v: int(255 * min(1.0, (255 - v) / 110)))          # transparent on the left edge
        img.paste(p, (W - pw, 0), fade)
        text_right = W - pw - 24

    gradient_bar(img, 0, 0, W, 6)

    # label
    tracked(d, (PAD, PAD), entry["kicker"].upper(), mono(20, medium=True), TEAL9, 3.2)

    # title: as large as fits in three lines
    width = text_right - PAD
    for size in (76, 68, 60, 54, 48):
        tf = jakarta(size, 520)
        lines = wrap(entry["title"], tf, width, 3)
        if not lines[-1].endswith("…"): break
    y = PAD + 56
    for ln in lines:
        d.text((PAD, y), ln, font=tf, fill=TEXT12)
        y += int(size * 1.08)

    # summary, under the title, in as many lines as are left
    df = jakarta(31, 400)
    y += 34
    room = int((H - 112 - y) / 43)
    if entry.get("dek") and room > 0:
        for ln in wrap(entry["dek"], df, width, min(room, 4)):
            d.text((PAD, y), ln, font=df, fill=TEXT10)
            y += 43

    # footer: name, and the address
    d.line([(PAD, H - 92), (text_right, H - 92)], fill=INK5, width=1)
    d.text((PAD, H - 72), "Harsh Rastogi", font=jakarta(26, 640), fill=TEXT12)
    addr = "harshrastogi.au"
    af = mono(20)
    aw = sum(af.getlength(c) + 1.5 for c in addr)
    tracked(d, (text_right - aw, H - 68), addr, af, TEXT8, 1.5)

    img.save(path, "JPEG", quality=88, optimize=True, progressive=True)

def main():
    manifest = os.path.join(ROOT, "scripts", "og-cards.json")
    if not os.path.exists(manifest):
        sys.exit("scripts/og-cards.json is missing: run `npm run build` first")
    check_fonts()
    entries = json.load(open(manifest))
    os.makedirs(OUT, exist_ok=True)
    wanted = {e["file"] for e in entries}
    drawn = 0
    for e in entries:
        path = os.path.join(OUT, e["file"])
        if os.path.exists(path): continue
        card(e, path); drawn += 1
        print("drew", e["file"])
    removed = 0
    for f in os.listdir(OUT):
        if f.endswith(".jpg") and f not in wanted:
            os.remove(os.path.join(OUT, f)); removed += 1
            print("removed", f)
    print(f"{drawn} card(s) drawn, {removed} removed, {len(entries)} in use")

if __name__ == "__main__":
    main()
