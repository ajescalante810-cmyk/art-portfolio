"""Make small cut-out copies of the paintings for the studio wall.

Reads assets/images/* and writes ONLY to assets/wall/*.webp
and _data/wall.yml (the size of each copy, used to lay out the wall).
The original photos are opened read-only and are never modified.

Usage (from the repo root):  python scripts/make-wall-images.py [slug ...]
"""
import glob, os, random, re, sys
from multiprocessing import Pool
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

Image.MAX_IMAGE_PIXELS = None
OUT, WORK, LONG = "assets/wall", 1600, 1100

def rect(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]

def norm(w, h, *quads):
    return [[(x / w, y / h) for x, y in q] for q in quads]

# Rough canvas corners (top-left, clockwise) as fractions of the upright photo.
# They are snapped to the real edges below. Slugs not listed use the full photo.
QUADS = {
    "a-kind-of-bu": norm(370, 262, rect(20, 29, 173, 235), rect(192, 29, 346, 235)),
    "a-long-road-to-heaven": norm(370, 204, [(9, 47), (364, 45), (361, 143), (12, 143)]),
    "couples-study": norm(257, 300, [(21, 57), (245, 57), (238, 240), (23, 236)]),
    "decisions": norm(1753, 2100, [(183, 221), (1566, 216), (1532, 1782), (218, 1772)]),
    "fallen-angels": norm(225, 300, [(9, 48), (212, 47), (205, 245), (14, 243)]),
    "figuring-it-out": norm(260, 300, rect(16, 18, 243, 279)),
    "i-shall-be-released": norm(1831, 2016, [(67, 305), (1783, 306), (1736, 1757), (121, 1718)]),
    "like-what-you-see": norm(370, 130, rect(40, 19, 304, 111)),
    "nose-explosion": norm(1659, 2212, [(118, 376), (1557, 365), (1526, 1803), (169, 1805)]),
    "soul-on-fire": norm(1652, 2254, [(109, 235), (1528, 240), (1506, 1930), (141, 1926)]),
    "tea-on-the-parents-bookshelf": norm(303, 300, rect(30, 30, 273, 270)),
    "three-wise-men": norm(305, 300, rect(50, 47, 259, 258)),
    "traces-of-touch": norm(1764, 2084, [(206, 256), (1540, 248), (1517, 1777), (246, 1777)]),
    "until-the-day-is-night-and-night-becomes-the-day":
        norm(1823, 2016, [(57, 286), (1760, 287), (1723, 1734), (88, 1710)]),
    "we-all-fall-down": norm(278, 300, [(7, 22), (265, 25), (260, 278), (9, 273)]),
}
LOOSE = {"a-long-road-to-heaven"}  # unstretched: follow the wavy top and bottom edges
# Hand-traced side edges for LOOSE pieces (1 = right, top down; 3 = left, bottom up).
SIDES = {"a-long-road-to-heaven": {
    1: norm(6000, 3308, [(5918, 772), (5882, 991), (5862, 1313), (5850, 1636), (5846, 1958), (5850, 2300)])[0],
    3: norm(6000, 3308, [(176, 2300), (174, 1958), (170, 1636), (160, 1313), (150, 991), (130, 760)])[0]}}
# Outlines used exactly as written, no snapping.
TRACED = {
    "la-choza-de-azucar": norm(1403, 580, rect(14, 32, 460, 544), rect(479, 35, 924, 543), rect(943, 29, 1389, 547)),
    "spaced-out": norm(1659, 2212, [
        (312.6, 514.4), (314, 513.4), (560, 508.8), (800, 503.8), (1050, 499), (1290, 494.2), (1295, 495.4),
        (1296.3, 498), (1296.8, 900), (1297.2, 1400), (1297.4, 1788), (1296.4, 1789), (1280, 1789.5), (1050, 1791.2),
        (800, 1794.8), (590, 1797.4), (360, 1801.6), (342.6, 1801.6), (333.8, 1400), (324, 950)]),
    "taking-up-space": norm(1500, 947, [
        (38, 189), (120, 185), (210, 175), (305, 182), (400, 178), (500, 172), (590, 161), (680, 180), (760, 167),
        (850, 155), (960, 154), (1080, 144), (1200, 139), (1310, 136), (1381, 135), (1388, 210), (1393, 330),
        (1397, 420), (1392, 560), (1393, 660), (1394, 714), (1383, 735), (1300, 733), (1180, 733), (1050, 737),
        (950, 734), (850, 732), (800, 725), (700, 715), (600, 719), (500, 725), (400, 725), (300, 722), (200, 719),
        (100, 712), (50, 709), (50, 640), (51, 500), (45, 400), (41, 300), (36, 206)]),
}
SHAPED = {"in-likeness"}                               # ovals: separate from the wall by tone

def edge_points(px, w, h, a, b, reach, n=90):
    """Strongest outside/inside colour change along the edge a->b (clockwise)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = (dx * dx + dy * dy) ** .5
    nx, ny = dy / L, -dx / L  # outward normal
    pts = []
    for i in range(n):
        t = .02 + .96 * i / (n - 1)
        bx, by = a[0] + dx * t, a[1] + dy * t
        line = [px[min(max(int(bx + nx * k), 0), w - 1), min(max(int(by + ny * k), 0), h - 1)]
                for k in range(-reach - 4, reach + 5)]
        best, at = -1, 0
        for j in range(4, len(line) - 4):
            s = sum(abs(sum(p[c] for p in line[j - 4:j]) - sum(p[c] for p in line[j:j + 4])) for c in range(3))
            if s > best:
                best, at = s, j - reach - 4
        pts.append((bx + nx * at, by + ny * at, t, at))
    return pts, (nx, ny)

def fit(pts):
    """RANSAC line; returns two points on it."""
    rnd, best = random.Random(1), None
    for _ in range(400):
        p, q = rnd.sample(pts, 2)
        dx, dy = q[0] - p[0], q[1] - p[1]
        L = (dx * dx + dy * dy) ** .5
        if L < 40: continue
        inl = [r for r in pts if abs((r[0] - p[0]) * dy - (r[1] - p[1]) * dx) / L < 1.8]
        if best is None or len(inl) > len(best): best = inl
    mx, my = sum(p[0] for p in best) / len(best), sum(p[1] for p in best) / len(best)
    sxx = sum((p[0] - mx) ** 2 for p in best); syy = sum((p[1] - my) ** 2 for p in best)
    sxy = sum((p[0] - mx) * (p[1] - my) for p in best)
    if sxx > syy: d = (1, sxy / sxx)
    else: d = (sxy / syy, 1)
    return (mx, my), d, len(best) / len(pts)

def meet(l1, l2):
    (x1, y1), (a, b) = l1[:2]; (x2, y2), (c, d) = l2[:2]
    t = ((x2 - x1) * d - (y2 - y1) * c) / (a * d - b * c)
    return x1 + a * t, y1 + b * t

def outline(im, quad, loose, sides={}):
    w, h = im.size; px = im.load()
    q = [(x * w, y * h) for x, y in quad]
    reach = int(max(w, h) * (.022 if loose else .014))
    if loose:
        poly = []
        for i in range(4):
            if i in sides:
                poly += [(x * w, y * h) for x, y in sides[i]]; continue
            pts, (nx, ny) = edge_points(px, w, h, q[i], q[(i + 1) % 4], reach, 140)
            at = [p[3] for p in pts]
            for j, p in enumerate(pts):
                win = sorted(at[max(0, j - 5):j + 6]); m = win[len(win) // 2] - 1.5
                poly.append((p[0] + nx * (m - p[3]), p[1] + ny * (m - p[3])))
        return poly, 1
    lines = [fit(edge_points(px, w, h, q[i], q[(i + 1) % 4], reach)[0]) for i in range(4)]
    c = [meet(lines[i - 1], lines[i]) for i in range(4)]
    cx, cy = sum(p[0] for p in c) / 4, sum(p[1] for p in c) / 4
    inset = 1.5  # px at WORK size, hides the wall-coloured fringe
    c = [(x + (inset if x < cx else -inset), y + (inset if y < cy else -inset)) for x, y in c]
    return c, min(l[2] for l in lines)

def hull(points):
    pts = sorted(set(points)); out = []
    for seq in (pts, pts[::-1]):
        part = []
        for p in seq:
            while len(part) > 1 and ((part[-1][0] - part[-2][0]) * (p[1] - part[-2][1])
                                     - (part[-1][1] - part[-2][1]) * (p[0] - part[-2][0])) <= 0: part.pop()
            part.append(p)
        out += part[:-1]
    return out

def ovals(mask):
    """Smooth convex outline of every sizeable blob in a black/white mask."""
    m, found = mask.point(lambda v: 255 if v > 127 else 0), []
    while (box := m.point(lambda v: 255 if v == 255 else 0).getbbox()):
        row = m.crop((0, box[1], m.width, box[1] + 1)).point(lambda v: 255 if v == 255 else 0)
        ImageDraw.floodfill(m, (row.getbbox()[0], box[1]), 100)
        blob = m.point(lambda v: 255 if v == 100 else 0); b = blob.getbbox(); pts = []
        for y in range(b[1], b[3]):
            r = blob.crop((0, y, m.width, y + 1)).getbbox()
            pts += [(r[0], y), (r[2], y)]
        if (b[2] - b[0]) * (b[3] - b[1]) > m.width * m.height * .005: found.append(hull(pts))
        m = m.point(lambda v: 0 if v == 100 else v)
    return found

def shadow(slug, inches):
    """Soft shadow as its own tiny image, so the browser never has to compute one."""
    cut = Image.open(f"{OUT}/{slug}.webp").convert("RGBA").getchannel("A")
    k = 3 * inches / max(cut.size)  # 3 px per inch is plenty for something this soft
    w, h = round(cut.width * k), round(cut.height * k); pad = 30
    a = Image.new("L", (w + 2 * pad, h + 2 * pad), 0); a.paste(cut.resize((w, h), Image.LANCZOS), (pad, pad))
    near = ImageChops.offset(a, 0, 1).filter(ImageFilter.GaussianBlur(1.5)).point(lambda v: v * .26)
    far = ImageChops.offset(a, 0, 7).filter(ImageFilter.GaussianBlur(6.5)).point(lambda v: v * .26)
    im = Image.new("RGBA", a.size, (30, 28, 22, 0)); im.putalpha(ImageChops.screen(near, far))
    im.save(f"{OUT}/shadow/{slug}.webp", "WEBP", quality=60, alpha_quality=80, method=6)
    pct = lambda v, size: round(100 * v / size, 2)
    return [pct(-pad, w), pct(-pad, h), pct(a.width, w), pct(a.height, h)]

def make(job):
    slug, src = job
    raw = Image.open(src); icc = raw.info.get("icc_profile")
    raw.draft("RGB", (WORK * 2, WORK * 2))
    im = ImageOps.exif_transpose(raw).convert("RGB")
    im.thumbnail((WORK, WORK), Image.LANCZOS)
    w, h = im.size; score = 1
    if slug in SHAPED:
        lum = im.convert("L").filter(ImageFilter.MedianFilter(5))
        dark = lum.point(lambda v: 255 if v < 118 else 0)
        pad = Image.new("L", (w + 2, h + 2), 0); pad.paste(dark, (1, 1))
        for k in (9, 9): pad = pad.filter(ImageFilter.MaxFilter(k))
        ImageDraw.floodfill(pad, (0, 0), 128)
        solid = pad.point(lambda v: 0 if v == 128 else 255)
        for k in (9, 9, 5): solid = solid.filter(ImageFilter.MinFilter(k))
        mask = solid.crop((1, 1, w + 1, h + 1))
        big = Image.new("L", (w * 4, h * 4), 0); d = ImageDraw.Draw(big)
        for poly in ovals(solid): d.polygon([(x * 4, y * 4) for x, y in poly], fill=255)
        mask = big.resize((w, h), Image.LANCZOS)
    elif slug in TRACED:
        big = Image.new("L", (w * 4, h * 4), 0); d = ImageDraw.Draw(big)
        for poly in TRACED[slug]: d.polygon([(x * w * 4, y * h * 4) for x, y in poly], fill=255)
        mask = big.resize((w, h), Image.LANCZOS)
    elif slug in QUADS:
        big = Image.new("L", (w * 4, h * 4), 0); d = ImageDraw.Draw(big)
        for quad in QUADS[slug]:
            poly, s = outline(im, quad, slug in LOOSE, SIDES.get(slug, {})); score = min(score, s)
            d.polygon([(x * 4, y * 4) for x, y in poly], fill=255)
        mask = big.resize((w, h), Image.LANCZOS)
    else:
        mask = None
    if mask:
        im.putalpha(mask); im = im.crop(mask.point(lambda v: 255 if v > 8 else 0).getbbox())
    im.thumbnail((LONG, LONG), Image.LANCZOS)
    out = f"{OUT}/{slug}.webp"
    im.save(out, "WEBP", quality=86, method=5, icc_profile=icc or b"")
    return f"{slug:50} {im.size[0]:5}x{im.size[1]:<5} {os.path.getsize(out) // 1024:4} KB  edge fit {score:.2f}"

def long_side(text):
    m = re.search(r"^wall_inches: *([\d.]+)", text, re.M)
    d = re.search(r'^dimensions: "([\d.]+) x ([\d.]+)', text, re.M)
    return float(m.group(1)) if m else max(map(float, d.groups())) if d else 60

if __name__ == "__main__":
    os.makedirs(OUT + "/shadow", exist_ok=True)
    args = sys.argv[1:]; only_shadows = "--shadows" in args; want = {a for a in args if a[0] != "-"}
    jobs, inches = [], {}
    for f in sorted(glob.glob("_gallery/*.md")):
        slug, text = os.path.basename(f)[:-3], open(f, encoding="utf-8").read()
        inches[slug] = long_side(text)
        if want and slug not in want: continue
        jobs.append((slug, re.search(r"teaser: /(\S+)", text).group(1)))
    if not only_shadows:
        with Pool(min(4, len(jobs))) as p:
            for line in p.imap(make, jobs): print(line)
    with open("_data/wall.yml", "w", encoding="utf-8", newline="\n") as y:
        y.write("# Generated by scripts/make-wall-images.py - do not edit by hand.\n")
        y.write("# w, h: size of the copy. s: left, top, width, height of its shadow, in % of the painting.\n")
        for slug in inches:
            if not os.path.exists(f"{OUT}/{slug}.webp"): continue
            w, h = Image.open(f"{OUT}/{slug}.webp").size
            y.write(f"{slug}: {{ w: {w}, h: {h}, s: {shadow(slug, inches[slug])} }}\n")
