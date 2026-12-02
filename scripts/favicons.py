"""
favicons.py: draw every favicon and app icon from the HR mark's vector.

The mark (assets/logo-hr.svg: the shared-stem HR ligature and the green
crosshair) is rebuilt here as polygons and rasterised at high resolution,
then reduced with a box filter, which is exactly how a renderer computes
anti-aliased coverage. Each size sets how much of the tile the mark fills:
small tab icons get a little more so they stay legible, but every size
leaves the dark tile a clear margin round the letters.

At 16, 32 and 48 px the strokes are thickened to a whole pixel and snapped
to the pixel grid, because at true weight they fall under a pixel and blur.

    python3 scripts/favicons.py

writes favicon-16/32/48.png, favicon.ico (16, 32, 48), apple-touch-icon.png
(180), android-chrome-192.png and android-chrome-512.png at the site root.
"""
import math, os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TILE = (0x10, 0x11, 0x12)          # ink-1, the site's background and theme colour
WHITE = (0xFF, 0xFF, 0xFF)
GREEN = (0x9A, 0xD3, 0xAC)
MARK_W, MARK_H = 628, 472          # the SVG's viewBox

def mark_shapes():
    """The SVG's paths, as polygons in viewBox units: (colour, [points])."""
    def rect(x0, y0, x1, y1): return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    bowl = []
    for i in range(0, 181):                      # outer edge: circle r133 about (495,133), top to bottom
        t = math.radians(-90 + i)
        bowl.append((495 + 133 * math.cos(t), 133 + 133 * math.sin(t)))
    bowl.append((495, 240))
    for i in range(0, 181):                      # inner edge: ellipse 98x106 about (495,134), bottom to top
        t = math.radians(90 - i)
        bowl.append((495 + 98 * math.cos(t), 134 + 106 * math.sin(t)))
    white = [
        rect(0, 0, 36, 472),                                     # H, left stem
        rect(36, 217, 267, 245),                                 # H, crossbar
        [(267, 0), (303, 0), (303, 200), (267, 214)],            # shared stem, upper
        [(267, 266), (303, 280), (303, 472), (267, 472)],        # shared stem, lower
        rect(358, 0, 495, 28),                                   # R, top bar
        bowl,                                                    # R, bowl
        [(426.7, 240), (495, 240), (495, 266), (482.6, 266), (624.74, 472), (586.78, 472)],  # R, leg
    ]
    green = [rect(289, 238.25, 409, 243.75), rect(346.25, 181, 351.75, 301)]   # the crosshair
    return white, green

def icon(size, fill, rounded, stem_px=None):
    """size px square; the mark is `fill` of the tile's width. With stem_px,
    the strokes are thickened so a stem is exactly that many pixels, and the
    mark is placed so the stems and the crossbar sit on whole pixels."""
    ss = max(4, 1024 // size)                    # supersampling factor
    N = size * ss
    k = fill * size / MARK_W                     # target px per viewBox unit
    stem = 36 * k                                # stem width at true weight, in target px
    grow = max(0.0, (stem_px - stem) / 2) if stem_px else 0.0
    x0 = (size - MARK_W * k) / 2
    y0 = (size - MARK_H * k) / 2
    if stem_px:
        x0 = round(x0 - grow) + grow             # left edge of the left stem on a pixel edge
        y0 = round(y0 + 217 * k - grow) - 217 * k + grow   # top of the crossbar on a pixel edge
    white, green = mark_shapes()

    def layer(polys):
        m = Image.new("L", (N, N), 0)
        d = ImageDraw.Draw(m)
        for poly in polys:
            d.polygon([((x0 + x * k) * ss, (y0 + y * k) * ss) for x, y in poly], fill=255)
        r = int(round(grow * ss))
        if r > 0: m = m.filter(ImageFilter.MaxFilter(2 * r + 1))
        return m

    img = Image.new("RGBA", (N, N), (0, 0, 0, 0))
    tile = Image.new("L", (N, N), 0)
    td = ImageDraw.Draw(tile)
    if rounded: td.rounded_rectangle([0, 0, N - 1, N - 1], radius=int(N * 0.2), fill=255)
    else: td.rectangle([0, 0, N - 1, N - 1], fill=255)
    img.paste(TILE + (255,), (0, 0), tile)
    img.paste(WHITE + (255,), (0, 0), layer(white))
    img.paste(GREEN + (255,), (0, 0), layer(green))
    img.putalpha(tile)
    return img.reduce(ss)

def main():
    # tab icons: rounded tile, transparent corners. Each size's scale puts the
    # shared stem a whole number of pixels from the left stem (267 viewBox
    # units = n px), so both stems land on the pixel grid; that sets the fill.
    small = {16: (5, 1), 32: (8, 2), 48: (12, 2)}            # size: (n px to the shared stem, stem px)
    tabs = {}
    for s, (n, stem_px) in small.items():
        fill = (n / 267) * MARK_W / s
        tabs[s] = icon(s, fill, rounded=True, stem_px=stem_px)
    for s, im in tabs.items():
        im.save(os.path.join(ROOT, f"favicon-{s}.png"))
    tabs[48].save(os.path.join(ROOT, "favicon.ico"), sizes=[(16, 16), (32, 32), (48, 48)],
                  append_images=[tabs[16], tabs[32]])
    # home-screen icons: full square (iOS and Android round them), more margin
    for name, s in [("apple-touch-icon.png", 180), ("android-chrome-192.png", 192), ("android-chrome-512.png", 512)]:
        icon(s, 0.54, rounded=False).convert("RGB").save(os.path.join(ROOT, name), optimize=True)
    print("favicons written")

if __name__ == "__main__":
    main()
