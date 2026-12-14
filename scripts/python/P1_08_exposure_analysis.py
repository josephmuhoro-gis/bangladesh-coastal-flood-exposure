"""P1-08: flood exposure tables, 1 km priority screening and print-quality maps.
Inputs (data/processed): flood_union4_land_aug2024.tif (10 m, scripts/gee/09), worldcover_landuse_10m.tif and worldpop_groups_2020_100m.tif (scripts/gee/07), district outlines in p1_exposure_by_district.csv
Outputs: data/package/*.csv (HXL tagged), maps/*.png.  Usage: python P1_08_exposure_analysis.py <project_root>"""
import sys, json, pathlib
import numpy as np, pandas as pd, rasterio
import geopandas as gpd
from shapely.geometry import shape, box
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import ListedColormap, Normalize, LinearSegmentedColormap
from matplotlib.patches import Patch

root = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(".")
proc, pkg, maps = root / "data/processed", root / "data/package", root / "maps"
pkg.mkdir(parents=True, exist_ok=True); maps.mkdir(exist_ok=True)

# ---------- exposure computed from the 10 m flood map ----------
from rasterio.features import rasterize
from rasterio.warp import reproject, Resampling
raw = pd.read_csv(proc / "p1_exposure_by_district.csv")          # district outlines only (FAO GAUL via Earth Engine)
names = list(raw["ADM2_NAME"]); geoms = [shape(json.loads(s)) for s in raw[".geo"]]
with rasterio.open(proc / "flood_union4_land_aug2024.tif") as r:
    flood = r.read(1); ft = r.transform; fres = r.res[0]; fb = r.bounds
with rasterio.open(proc / "worldcover_landuse_10m.tif") as r:
    lu = r.read(1)
with rasterio.open(proc / "worldpop_groups_2020_100m.tif") as r:
    pop = r.read().astype("float64"); pt = r.transform; pshape = (r.height, r.width)
pop = np.nan_to_num(pop)                                           # no-data cells = no people
KM = 111319.49079327357
def pix_ha(res, top, n):                                           # area of one pixel (ha) for each row
    lat_ = top - (np.arange(n) + 0.5) * res
    return (res * KM) ** 2 * np.cos(np.radians(lat_)) / 10000
# district id on both grids (pixel centres)
did10 = rasterize([(g_, i + 1) for i, g_ in enumerate(geoms)], out_shape=flood.shape, transform=ft, dtype="uint8")
did100 = rasterize([(g_, i + 1) for i, g_ in enumerate(geoms)], out_shape=pshape, transform=pt, dtype="uint8")
rha = pix_ha(fres, fb.top, flood.shape[0])[:, None]
crop, built = (lu == 1), (lu == 2)
rows = {}
for i, n in enumerate(names, start=1):
    m = did10 == i
    rows[n] = dict(area_ha=float((m * rha).sum()), area_ha_flooded=float(((m & (flood == 1)) * rha).sum()),
                   cropland_ha=float(((m & crop) * rha).sum()), cropland_ha_flooded=float(((m & crop & (flood == 1)) * rha).sum()),
                   builtup_ha=float(((m & built) * rha).sum()), builtup_ha_flooded=float(((m & built & (flood == 1)) * rha).sum()))
def to_pop_grid(mask10):                                           # share of each 100 m cell covered by a 10 m mask
    out = np.zeros(pshape, "float32")
    reproject(mask10.astype("float32"), out, src_transform=ft, src_crs="EPSG:4326", dst_transform=pt, dst_crs="EPSG:4326",
              resampling=Resampling.average)
    return out
f_flood = to_pop_grid(flood == 1)
f_fcrop = to_pop_grid((flood == 1) & crop)
f_crop = to_pop_grid(crop)
del lu
pha = (pt.a * KM) ** 2 * np.cos(np.radians(pt.f + (np.arange(pshape[0]) + 0.5) * pt.e))[:, None] / 10000 * np.ones(pshape)
names_pop = ["pop_total", "women_15_49", "children_u5", "people_65plus"]
for i, n in enumerate(names, start=1):
    m = did100 == i
    for k_, nm in enumerate(names_pop):
        rows[n][nm] = float(pop[k_][m].sum()); rows[n][nm + "_flooded"] = float((pop[k_] * f_flood)[m].sum())
dist = gpd.GeoDataFrame(pd.DataFrame(rows).T.reset_index().rename(columns={"index": "district"}), geometry=geoms, crs=4326)
dist["vulnerable_flooded"] = dist.children_u5_flooded + dist.women_15_49_flooded + dist.people_65plus_flooded
t = pd.DataFrame({
    "district": dist.district,
    "area_ha": dist.area_ha.round(0), "flood_ha": dist.area_ha_flooded.round(0),
    "pct_area_flooded": (dist.area_ha_flooded / dist.area_ha * 100).round(1),
    "pop_total": dist.pop_total.round(0), "pop_flooded": dist.pop_total_flooded.round(0),
    "pct_pop_flooded": (dist.pop_total_flooded / dist.pop_total * 100).round(1),
    "women_15_49_flooded": dist.women_15_49_flooded.round(0),
    "children_u5_flooded": dist.children_u5_flooded.round(0),
    "people_65plus_flooded": dist.people_65plus_flooded.round(0),
    "cropland_ha": dist.cropland_ha.round(0), "cropland_flooded_ha": dist.cropland_ha_flooded.round(0),
    "pct_cropland_flooded": (dist.cropland_ha_flooded / dist.cropland_ha * 100).round(1),
}).sort_values("district")
tot = {c: t[c].sum() for c in ["area_ha", "flood_ha", "pop_total", "pop_flooded", "women_15_49_flooded",
                                "children_u5_flooded", "people_65plus_flooded", "cropland_ha", "cropland_flooded_ha"]}
tot.update(district="Three districts", pct_area_flooded=round(tot["flood_ha"] / tot["area_ha"] * 100, 1),
           pct_pop_flooded=round(tot["pop_flooded"] / tot["pop_total"] * 100, 1),
           pct_cropland_flooded=round(tot["cropland_flooded_ha"] / tot["cropland_ha"] * 100, 1))
t = pd.concat([t, pd.DataFrame([tot])], ignore_index=True)
hxl = ["#adm2+name", "#area+ha", "#area+ha+flooded", "#indicator+pct+area_flooded", "#population+total", "#affected+inneed",
       "#indicator+pct+pop_flooded", "#affected+f+age_15_49", "#affected+children+age_0_4", "#affected+age_65plus",
       "#area+cropland+ha", "#area+cropland+ha+flooded", "#indicator+pct+cropland_flooded"]
def write_hxl(df, tags, name):
    with open(pkg / name, "w", newline="") as f:
        f.write(",".join(df.columns) + "\n" + ",".join(tags) + "\n"); df.to_csv(f, header=False, index=False)
write_hxl(t, hxl, "district_exposure.csv")
print(t.T)
bq = dist[["district", "builtup_ha", "builtup_ha_flooded"]].round(1); print(bq)
bq.to_csv(proc / "qa_builtup_check.csv", index=False)

# ---------- 1 km grid and priority screening ----------
S = 1000 / KM                                                      # 1 km cell size in degrees (EPSG:4326 grid)
lon_c = pt.c + (np.arange(pshape[1]) + 0.5) * pt.a
lat_c = pt.f + (np.arange(pshape[0]) + 0.5) * pt.e
LON, LAT = np.meshgrid(lon_c, lat_c)
inside = did100 > 0
gx, gy = np.floor(LON[inside] / S).astype(int), np.floor(LAT[inside] / S).astype(int)
cellsdf = pd.DataFrame({"gx": gx, "gy": gy, "area_ha": pha[inside], "area_ha_flooded": (pha * f_flood)[inside],
                        "cropland_ha_flooded": (pha * f_fcrop)[inside], "cropland_ha": (pha * f_crop)[inside]})
for k_, nm in enumerate(names_pop):
    cellsdf[nm] = pop[k_][inside]; cellsdf[nm + "_flooded"] = (pop[k_] * f_flood)[inside]
g = cellsdf.groupby(["gx", "gy"], as_index=False).sum()
g["lon0"], g["lat0"] = g.gx * S, g.gy * S
g["vulnerable_flooded"] = g.children_u5_flooded + g.women_15_49_flooded + g.people_65plus_flooded
g["pct_cell_flooded"] = g.area_ha_flooded / g.area_ha * 100
f = g[g.area_ha_flooded > 0].copy()
for c, n in [("pop_total_flooded", "r_people"), ("vulnerable_flooded", "r_vuln"),
             ("cropland_ha_flooded", "r_crop"), ("pct_cell_flooded", "r_extent")]:
    f[n] = f[c].rank(pct=True)
f["priority_index"] = (f[["r_people", "r_vuln", "r_crop", "r_extent"]].mean(axis=1) * 100).round(1)
cut = f.priority_index.quantile(0.90)
f["tier"] = np.where(f.priority_index >= cut, "1 - highest (top 10%)",
             np.where(f.priority_index >= f.priority_index.quantile(0.70), "2 - high", "3 - moderate"))
cells = f.assign(lon_center=(f.lon0 + S / 2).round(5), lat_center=(f.lat0 + S / 2).round(5))[
    ["lon_center", "lat_center", "pop_total", "pop_total_flooded", "vulnerable_flooded", "cropland_ha_flooded",
     "pct_cell_flooded", "priority_index", "tier"]]
cells = cells.round({c: 1 for c in cells.columns if c not in ("lon_center", "lat_center", "tier")})
cells.insert(0, "cell_id", [f"c{i:04d}" for i in range(len(cells))])
write_hxl(cells, ["#meta+id", "#geo+lon", "#geo+lat", "#population+total", "#affected+inneed", "#affected+inneed+vulnerable",
                  "#area+cropland+ha+flooded", "#indicator+pct+cell_flooded", "#indicator+score+priority", "#status+priority_tier"],
          "grid_1km_priority.csv")
top = cells[cells.tier.str.startswith("1")]
print("cells with flooding:", len(f), "| tier-1 cells:", len(top), "| people flooded in tier 1:", round(top.pop_total_flooded.sum()),
      "of", round(f.pop_total_flooded.sum()), f"({top.pop_total_flooded.sum() / f.pop_total_flooded.sum() * 100:.0f}%)")
f["geometry"] = [box(a, b, a + S, b + S) for a, b in zip(f.lon0, f.lat0)]
grid = gpd.GeoDataFrame(f, geometry="geometry", crs=4326)
summ = pd.DataFrame({"measure": ["Cells with flooding", "Tier 1 cells", "People flooded (grid)", "People flooded in tier 1 cells",
                                 "Share of flooded people in tier 1 cells (%)"],
                     "value": [len(f), len(top), round(f.pop_total_flooded.sum()), round(top.pop_total_flooded.sum()),
                               round(top.pop_total_flooded.sum() / f.pop_total_flooded.sum() * 100, 1)]})
write_hxl(summ, ["#meta+measure", "#meta+value"], "priority_summary.csv")

# ---------- maps ----------
INK, MUTED, BG, GREY = "#222222", "#6b6b6b", "#ffffff", "#ece9e4"
SRC = ("Sources: Copernicus Sentinel-1 GRD (ESA) processed in Google Earth Engine; WorldPop 2020 age-sex; ESA WorldCover 2021; JRC Global Surface Water; "
       "Copernicus DEM; FAO GAUL 2015 district boundaries. Analysis: J. M. Mwangi.")
blue = LinearSegmentedColormap.from_list("b", ["#e8f1fa", "#8fbce6", "#2f7ec2", "#0b3d7a"])
orange = LinearSegmentedColormap.from_list("o", ["#fdeadc", "#f4a96b", "#c9611f", "#7e3108"])
def frame(title, sub, note, aspect_fix=True):
    fig = plt.figure(figsize=(8.27, 10.5), facecolor=BG)
    ax = fig.add_axes([0.04, 0.20, 0.92, 0.64]); ax.set_axis_off()
    ax.set_aspect(1 / np.cos(np.radians(22.6)))
    fig.text(0.05, 0.94, title, fontsize=18, fontweight="bold", color=INK, va="top")
    fig.text(0.05, 0.905, sub, fontsize=10.5, color=MUTED, va="top")
    fig.text(0.05, 0.075, note + "\n" + SRC, fontsize=7, color=MUTED, va="top", wrap=True)
    ax2 = fig.add_axes([0.84, 0.12, 0.10, 0.06]); ax2.set_axis_off(); ax2.set_xlim(0, 1); ax2.set_ylim(0, 1)
    ax2.annotate("N", (0.5, 0.95), ha="center", fontsize=10, fontweight="bold", color=INK)
    ax2.annotate("", (0.5, 0.9), (0.5, 0.4), arrowprops=dict(arrowstyle="-|>", color=INK, lw=1.2))
    return fig, ax
def base(ax):
    dist.plot(ax=ax, color=GREY, edgecolor="none")
def outline(ax):
    dist.boundary.plot(ax=ax, color=INK, linewidth=0.8)
    for _, r in dist.iterrows():
        p = r.geometry.representative_point()
        ax.annotate(r.district, (p.x, p.y), ha="center", fontsize=8, color=INK, fontweight="bold",
                    bbox=dict(boxstyle="round,pad=0.15", fc="white", ec="none", alpha=0.8))
def scalebar(ax, km=20):
    x0, x1 = ax.get_xlim(); y0, y1 = ax.get_ylim(); L = km / (111.32 * np.cos(np.radians(22.6)))
    bx, by = x0 + 0.03 * (x1 - x0), y0 + 0.03 * (y1 - y0)
    ax.plot([bx, bx + L], [by, by], color=INK, lw=2.5, solid_capstyle="butt")
    ax.text(bx + L / 2, by + 0.012 * (y1 - y0), f"{km} km", ha="center", fontsize=8, color=INK)
minx, miny, maxx, maxy = dist.total_bounds
def lims(ax): ax.set_xlim(minx - 0.02, maxx + 0.02); ax.set_ylim(miny - 0.02, maxy + 0.02)

with rasterio.open(proc / "flood_union4_land_aug2024.tif") as r:
    a = r.read(1); b = r.bounds; res = r.res
lat = np.linspace(b.top, b.bottom, a.shape[0])
cell_ha = (res[0] * 111319.49) ** 2 * np.cos(np.radians(lat)) / 10000
raster_ha = float((a.sum(axis=1) * cell_ha).sum())
print("flood area from 10 m raster (ha):", round(raster_ha), "| table:", round(t.iloc[-1].flood_ha))
pd.DataFrame({"check": ["Flood area from 10 m raster (ha)", "Flood area in district table (ha)", "Difference (%)"],
              "value": [round(raster_ha), round(t.iloc[-1].flood_ha), round((t.iloc[-1].flood_ha / raster_ha - 1) * 100, 1)]}
             ).to_csv(proc / "qa_flood_area_check.csv", index=False)
k = 10; h, w = (a.shape[0] // k) * k, (a.shape[1] // k) * k
fl = a[:h, :w].reshape(h // k, k, w // k, k).max(axis=(1, 3)).astype(float); fl[fl == 0] = np.nan
fig, ax = frame("Flooded land, August 2024",
                "Sentinel-1 radar flood extent, Noakhali, Feni and Lakshmipur, 9 to 30 August 2024",
                f"Observed flood extent, not depth. Flooded land: {t.iloc[-1].flood_ha:,.0f} ha ({t.iloc[-1].pct_area_flooded}% of the three districts). "
                "Permanent water, steep terrain and non-land cover classes (mangrove, wetland, bare ground) are excluded.")
base(ax)
ext = [b.left, b.left + (w / a.shape[1]) * (b.right - b.left), b.top - (h / a.shape[0]) * (b.top - b.bottom), b.top]
ax.imshow(fl, cmap=ListedColormap(["#1f6fbf"]), vmin=0, vmax=1, extent=ext, origin="upper", interpolation="nearest", zorder=3)
ax.set_aspect(1 / np.cos(np.radians(22.6)))
outline(ax); lims(ax); scalebar(ax)
fig.legend(handles=[Patch(fc="#1f6fbf", label="Flooded land"), Patch(fc=GREY, label="Not flooded or excluded")], loc="lower left",
           bbox_to_anchor=(0.05, 0.12), frameon=False, fontsize=9)
fig.savefig(maps / "P1_map1_flood_extent_aug2024.png", dpi=300, facecolor=BG); plt.close(fig)

fig, ax = frame("People living on flooded land",
                "Estimated people in each 1 km cell inside the August 2024 flood extent",
                f"About {t.iloc[-1].pop_flooded:,.0f} people ({t.iloc[-1].pct_pop_flooded}% of the three districts) live on land mapped as flooded. "
                "Counts are WorldPop 2020 estimates spread over 100 m cells and show exposure, not casualties or displacement.")
base(ax)
norm = Normalize(0, float(np.percentile(grid.pop_total_flooded, 98)))
grid.plot(ax=ax, column="pop_total_flooded", cmap=blue, norm=norm, edgecolor="none")
outline(ax); lims(ax); scalebar(ax)
cax = fig.add_axes([0.06, 0.135, 0.36, 0.014])
cb = fig.colorbar(plt.cm.ScalarMappable(norm=norm, cmap=blue), cax=cax, orientation="horizontal"); cb.outline.set_visible(False)
cb.ax.tick_params(labelsize=8, colors=MUTED, length=0)
fig.text(0.06, 0.165, "People on flooded land per 1 km cell (scale capped at the 98th percentile)", fontsize=9, color=INK)
fig.savefig(maps / "P1_map2_people_exposed_1km.png", dpi=300, facecolor=BG); plt.close(fig)

tc = {"1 - highest (top 10%)": "#7e3108", "2 - high": "#e08a45", "3 - moderate": "#fbe1cb"}
fig, ax = frame("Where to look first: flood priority screening",
                "1 km cells ranked on people flooded, vulnerable people flooded, cropland flooded and extent of flooding",
                "Index = mean percentile rank of the four measures across the flooded cells (0 to 100). "
                "Vulnerable people = women 15 to 49, children under 5 and people over 65. Screening tool for targeting assessments, not a damage estimate.")
base(ax)
grid.plot(ax=ax, color=grid.tier.map(tc), edgecolor="none")
outline(ax); lims(ax); scalebar(ax)
fig.legend(handles=[Patch(fc=v, label=k_) for k_, v in tc.items()], loc="lower left", bbox_to_anchor=(0.05, 0.12), ncol=3,
           frameon=False, fontsize=8.5, title="Priority tier", title_fontsize=9, alignment="left")
fig.savefig(maps / "P1_map3_priority_screening.png", dpi=300, facecolor=BG); plt.close(fig)
print("maps done")
