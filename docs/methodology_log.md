# Methodology log - Project 1: Coastal Bangladesh flood exposure

## 2026-12-11 - Scope
- Study area: Noakhali, Feni and Lakshmipur (coastal districts, eastern Bangladesh)
- Event: August 2024 floods
- Reason for area: recent, well-documented event with a clear radar flood signal

## 2026-12-14 - Exposure analysis and priority screening (final method)

Flood extent (scripts 02 to 05): Sentinel-1 VV, orbit 114 pair (9 to 21 Aug 2024) united with orbit 77 pair (18 to 30 Aug 2024). Flooded where after < -16 dB and before minus after > 3 dB, 30 m focal median. Removed: permanent water (JRC occurrence >= 80%), slope >= 5 degrees (Copernicus DEM), and WorldCover classes other than tree, shrub, grass, crop and built-up (removes open water, herbaceous wetland, mangrove, bare ground). Result: 41,028 ha flooded inside the three districts (8.6%).

Exposure (scripts 07 and `P1_08_exposure_analysis.py`): WorldPop 2020 100 m age-sex bands (women 15 to 49 = F15 to F45, children under 5 = M0, M1, F0, F1, people 65+ = M and F 65 to 80) and WorldCover cropland (class 40), intersected with the 10 m flood map. For each 100 m population cell, the flooded share is the mean of the 10 m flood pixels inside it; people and cropland are multiplied by that share. Districts are assigned by cell centre. Total population 6,077,593; 427,465 people (7.0%) on flooded land.

Priority screening: 1 km cells (EPSG:4326 grid, nominal 1000 m) that contain flooded land. Index = mean percentile rank (0 to 100) of people flooded, vulnerable people flooded (women 15 to 49, children under 5, people 65+), flooded cropland (ha) and share of cell flooded. Tier 1 = top 10% (502 cells), tier 2 = up to the 70th percentile, tier 3 = the rest. Built-up land is left out of the index because radar change detection cannot detect flooding in built-up areas.

Checks: flooded area in the district table against the 10 m raster, 41,028 ha against 41,069 ha (0.1%); total population against Earth Engine WorldPop total, 6,077,593 against 6,077,535; district and grid people totals agree at 427,465.

Outputs: `data/package/` (three HXL CSV files), `maps/` (three print maps at 300 dpi), `DATA_QUALITY.md`.
