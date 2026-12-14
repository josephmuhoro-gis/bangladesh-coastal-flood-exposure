# Methodology log - Project 1: Coastal Bangladesh flood exposure

## 2026-12-11 - Scope
- Study area: Noakhali, Feni and Lakshmipur (coastal districts, eastern Bangladesh)
- Event: August 2024 floods
- Reason for area: recent, well-documented event with a clear radar flood signal

## 2026-12-14 - Flood extent, exposure and priority screening (final method)

Flood extent (`scripts/gee/09_flood_union_four_pairs.js`): Sentinel-1 VV, four same-orbit pairs, 12 days apart: orbit 150 (11 to 23 Aug 2024), orbit 114 (9 to 21 Aug), orbit 41 (16 to 28 Aug), orbit 77 (18 to 30 Aug). Flooded where after < -16 dB and before minus after > 3 dB, 30 m focal median; union of the four pairs. Removed: permanent water (JRC occurrence >= 80%), slope >= 5 degrees (Copernicus DEM), and WorldCover classes other than tree, shrub, grass, crop and built-up (removes open water, herbaceous wetland, mangrove, bare ground). Thresholds were set before the comparison with UNOSAT and not changed afterwards. Result: 51,626 ha flooded inside the three districts (10.8%).

Exposure (`scripts/gee/07_export_exposure_layers.js`, `scripts/python/P1_08_exposure_analysis.py`): WorldPop 2020 100 m age-sex bands (women 15 to 49 = F15 to F45, children under 5 = M0, M1, F0, F1, people 65+ = M and F 65 to 80) and WorldCover cropland (class 40), intersected with the 10 m flood map. For each 100 m population cell, the flooded share is the mean of the 10 m flood pixels inside it; people and cropland are multiplied by that share. Districts are assigned by cell centre. Total population 6,077,593; 545,481 people (9.0%) on flooded land; 49,550 ha of cropland (26.4%).

Priority screening: 1 km cells (EPSG:4326 grid, nominal 1000 m) that contain flooded land. Index = mean percentile rank (0 to 100) of people flooded, vulnerable people flooded (women 15 to 49, children under 5, people 65+), flooded cropland (ha) and share of cell flooded. Tier 1 = top 10% (499 cells, 214,917 people, 39%), tier 2 = up to the 70th percentile, tier 3 = the rest. Built-up land is left out of the index because radar change detection cannot detect flooding in built-up areas.

Checks: flooded area in the district table against the 10 m raster, 51,626 ha against 51,675 ha (0.1%); total population against Earth Engine WorldPop total, 6,077,593 against 6,077,535; district and grid people totals agree at 545,481.

Outputs: `data/package/` (three HXL CSV files), `maps/` (four print maps at 300 dpi), `DATA_QUALITY.md`.

## 2026-12-14 - Comparison with UNOSAT
- Reference: UNOSAT FL20240825BGD, Sentinel-1 flood water polygons for 18 to 26 Aug and 28 Aug to 4 Sep 2024 (HDX dataset 007de930-02e7-4b32-8a6c-774c86eb2c8f; preliminary, not field-validated)
- Method (`scripts/python/P1_09_unosat_comparison.py`): UNOSAT polygons rasterised onto the 10 m flood-map grid; comparison on cropland and built-up land (WorldCover classes 40 and 50) inside the three districts, permanent water removed (JRC occurrence >= 80%, `scripts/gee/08_export_permanent_water.js`)
- Result, three districts: flood map 49,558 ha, UNOSAT 99,358 ha, both 45,898 ha. 92.6% of the flood map is also in UNOSAT; 46.2% of UNOSAT is in the flood map; IoU 44.6%; F1 61.6%. By district, share of UNOSAT captured: Feni 66%, Lakshmipur 56%, Noakhali 30%
- Interpretation: high agreement where the flood map shows flooding, conservative overall; exposure figures are lower bounds. Differences in image dates, method, masks and track coverage are the likely causes and were not tested separately
- Outputs: `data/processed/validation_unosat_comparison.csv`, `maps/P1_map4_unosat_comparison.png`
