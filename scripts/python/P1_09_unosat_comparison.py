"""P1-09: independent comparison of the flood map with UNOSAT's Sentinel-1 flood extent (product FL20240825BGD).
Inputs : data/raw/FL20240825BGD_SHP.zip (UNOSAT, HDX dataset 007de930-02e7-4b32-8a6c-774c86eb2c8f),
         data/processed/flood_union4_land_aug2024.tif, jrc_permanent_water_10m.tif, worldcover_landuse_10m.tif,
         district outlines in p1_exposure_by_district.csv
Outputs: data/processed/validation_unosat_comparison.csv, maps/P1_map4_unosat_comparison.png
Usage  : python P1_09_unosat_comparison.py <project_root>"""
import sys, json, zipfile, tempfile, pathlib
import numpy as np, pandas as pd, rasterio, geopandas as gpd
from rasterio.features import rasterize
from shapely.geometry import shape, box
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap
from matplotlib.patches import Patch

root = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(".")
proc, raw, maps = root / "data/processed", root / "data/raw", root / "maps"
tmp = pathlib.Path(tempfile.mkdtemp()); zipfile.ZipFile(raw / "FL20240825BGD_SHP.zip").extractall(tmp)
shpdir = next(tmp.rglob("S1_20240818_20240826_FloodExtent_Bangladesh.shp")).parent

with rasterio.open(proc / "flood_union4_land_aug2024.tif") as r:
    mine = r.read(1).astype(bool); T = r.transform; shp = r.shape; b = r.bounds; res = r.res[0]
with rasterio.open(proc / "jrc_permanent_water_10m.tif") as r: pw = r.read(1).astype(bool)
with rasterio.open(proc / "worldcover_landuse_10m.tif") as r: land = r.read(1) > 0      # cropland and built-up
d = pd.read_csv(proc / "p1_exposure_by_district.csv")
names, geoms = list(d.ADM2_NAME), [shape(json.loads(s)) for s in d[".geo"]]
did = rasterize([(g, i + 1) for i, g in enumerate(geoms)], out_shape=shp, transform=T, dtype="uint8")
bb = box(b.left, b.bottom, b.right, b.top)

def unosat(name):
    g = gpd.read_file(shpdir / name, bbox=(b.left, b.bottom, b.right, b.top)).clip(bb)
    return rasterize([(x, 1) for x in g.geometry if not x.is_empty], out_shape=shp, transform=T, dtype="uint8").astype(bool)
u1 = unosat("S1_20240818_20240826_FloodExtent_Bangladesh.shp")
u2 = unosat("S1_20240828_20240904_FloodExtent_Bangladesh.shp")
uc = u1 | u2
lat = b.top - (np.arange(shp[0]) + 0.5) * res
ha = ((res * 111319.49) ** 2 * np.cos(np.radians(lat)) / 1e4)[:, None].astype("float32")
area = lambda m: float((m * ha).sum())
domain = (did > 0) & ~pw & land            # cropland and built-up inside the three districts, permanent water removed

def stats(label, u, mask):
    A, U = mine & mask, u & mask
    i, a, c = area(A & U), area(A), area(U)
    return dict(comparison=label, flood_map_ha=round(a), unosat_ha=round(c), both_ha=round(i),
                pct_of_flood_map_also_in_unosat=round(100 * i / a, 1), pct_of_unosat_also_in_flood_map=round(100 * i / c, 1),
                iou_pct=round(100 * i / area(A | U), 1), f1_pct=round(100 * 2 * i / (a + c), 1))
rows = [stats("Three districts | UNOSAT cumulative (18 Aug to 4 Sep)", uc, domain),
        stats("Three districts | UNOSAT 18 to 26 Aug", u1, domain),
        stats("Three districts | UNOSAT 28 Aug to 4 Sep", u2, domain)]
rows += [stats(f"{n} | UNOSAT cumulative", uc, domain & (did == i)) for i, n in enumerate(names, 1)]
out = pd.DataFrame(rows); out.to_csv(proc / "validation_unosat_comparison.csv", index=False); print(out.T)

# ---- comparison map (100 m blocks, dominant class) ----
k = 10; h, w = (shp[0] // k) * k, (shp[1] // k) * k
blk = lambda m: m[:h, :w].reshape(h // k, k, w // k, k).mean(axis=(1, 3))
fb, fu = blk(mine & domain), blk(uc & domain)
both, mo, uo = blk(mine & uc & domain), blk(mine & ~uc & domain), blk(uc & ~mine & domain)
cat = np.full(fb.shape, np.nan)
cat[uo > 0.25] = 2; cat[mo > 0.25] = 3; cat[both > 0.25] = 1
cols = ["#1f6fbf", "#e08a45", "#7a3b9e"]
INK, MUTED, GREY = "#222222", "#6b6b6b", "#ece9e4"
fig = plt.figure(figsize=(8.27, 10.5)); ax = fig.add_axes([0.04, 0.20, 0.92, 0.64]); ax.set_axis_off()
fig.text(0.05, 0.94, "Checking the flood map against UNOSAT", fontsize=18, fontweight="bold", color=INK, va="top")
fig.text(0.05, 0.905, "Flooded cropland and built-up land, 100 m blocks, August to early September 2024", fontsize=10.5, color=MUTED, va="top")
g = gpd.GeoDataFrame(geometry=geoms, crs=4326); g.plot(ax=ax, color=GREY, edgecolor="none")
ext = [b.left, b.left + (w / shp[1]) * (b.right - b.left), b.top - (h / shp[0]) * (b.top - b.bottom), b.top]
ax.imshow(cat, cmap=ListedColormap(cols), vmin=0.5, vmax=3.5, extent=ext, origin="upper", interpolation="nearest", zorder=3)
g.boundary.plot(ax=ax, color=INK, linewidth=0.8); ax.set_aspect(1 / np.cos(np.radians(22.6)))
ax.set_xlim(b.left, b.right); ax.set_ylim(b.bottom, b.top)
r0 = out.iloc[0]
fig.text(0.05, 0.075, (f"Of the area this analysis maps as flooded, {r0.pct_of_flood_map_also_in_unosat:.0f}% is also mapped as flooded by UNOSAT. "
        f"This analysis captures {r0.pct_of_unosat_also_in_flood_map:.0f}% of UNOSAT's flooded area, so it is a conservative extent. "
        "UNOSAT used Sentinel-1 images from 18 to 26 Aug and 28 Aug to 4 Sep with a machine-learning model; this analysis uses four same-orbit pairs (post-flood dates 21 to 30 Aug) and fixed thresholds.\n"
        "Sources: UNOSAT FL20240825BGD (HDX); Copernicus Sentinel-1 (ESA) processed in Google Earth Engine; ESA WorldCover 2021; JRC Global Surface Water; FAO GAUL 2015. Analysis: J. M. Mwangi."),
        fontsize=7, color=MUTED, va="top", wrap=True)
fig.legend(handles=[Patch(fc=cols[0], label="Flooded in both"), Patch(fc=cols[1], label="UNOSAT only"), Patch(fc=cols[2], label="This analysis only")],
           loc="lower left", bbox_to_anchor=(0.05, 0.12), ncol=3, frameon=False, fontsize=9)
fig.savefig(maps / "P1_map4_unosat_comparison.png", dpi=300); print("map done")
