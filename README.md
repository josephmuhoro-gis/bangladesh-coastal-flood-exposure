# Coastal Bangladesh flood exposure, August 2024

Where the August 2024 floods hit Noakhali, Feni and Lakshmipur, how many people and how much cropland were on flooded land, and which 1 km areas to look at first. The flood map is conservative (see Validation), so the figures are lower bounds.

![Flooded land](maps/P1_map1_flood_extent_aug2024.png)

## Key findings

| | Feni | Lakshmipur | Noakhali | Three districts |
|---|---:|---:|---:|---:|
| Flooded land (ha) | 11,978 | 13,268 | 15,782 | **41,028** |
| Share of district flooded | 13.5% | 9.2% | 6.5% | 8.6% |
| People on flooded land | 141,891 | 139,199 | 146,375 | **427,465** |
| Share of population | 10.5% | 8.0% | 4.9% | 7.0% |
| Cropland flooded (ha) | 11,646 | 12,889 | 14,894 | **39,429** |
| Share of cropland | 29.4% | 28.3% | 14.5% | 21.0% |

- Among the people on flooded land are about 124,000 women aged 15 to 49, 42,000 children under 5 and 25,000 people over 65.
- Feni and Lakshmipur have the highest shares of land, people and cropland flooded. Noakhali has the most people on flooded land in absolute terms because it is the largest district.
- 502 one-kilometre cells (top 10% on the priority index) hold 169,531 people on flooded land, 40% of the total.

## Validation

Checked against UNOSAT's independent Sentinel-1 flood extent (FL20240825BGD), on cropland and built-up land:
- **93%** of the area mapped as flooded here is also flooded in UNOSAT's map.
- This analysis captures **37%** of UNOSAT's flooded area. UNOSAT used images from 18 August to 4 September and a machine-learning model; this analysis uses two post-flood dates and fixed thresholds. The flood map is therefore conservative and exposure figures are lower bounds.

![Comparison with UNOSAT](maps/P1_map4_unosat_comparison.png)

Details and limits: [DATA_QUALITY.md](DATA_QUALITY.md).

## Maps

| People living on flooded land | Priority screening |
|---|---|
| ![People](maps/P1_map2_people_exposed_1km.png) | ![Priority](maps/P1_map3_priority_screening.png) |

## Method in brief

1. **Flood extent.** Sentinel-1 radar (VV) from two orbits, combined. Flooded where backscatter after the event is below -16 dB and has dropped by more than 3 dB. Permanent water, steep slopes and non-land cover classes removed.
2. **Exposure.** WorldPop 2020 age-sex population and ESA WorldCover cropland, intersected with the 10 m flood map. The flooded share of every 100 m population cell is measured from the 10 m pixels.
3. **Priority screening.** For each 1 km cell with flooding, the mean percentile rank of four measures: people flooded, vulnerable people flooded (women 15 to 49, children under 5, over 65), cropland flooded and share of the cell flooded. Top 10% = tier 1, down to the 70th percentile = tier 2, the rest tier 3.

Full details: [docs/methodology_log.md](docs/methodology_log.md). Checks and limitations: [DATA_QUALITY.md](DATA_QUALITY.md).

## Data package

`data/package/` holds three CSV files with HXL tags: `district_exposure.csv`, `grid_1km_priority.csv` and `priority_summary.csv`. See [data/package/README.md](data/package/README.md).

## Reproduce

1. Earth Engine: run `scripts/gee/05_cumulative_flood_landmask.js` (exports the 10 m flood map) and `scripts/gee/07_export_exposure_layers.js` (exports population and land-use layers). Save the GeoTIFFs and the district outline CSV in `data/processed/`.
2. `pip install -r requirements.txt`
3. `python scripts/python/P1_08_exposure_analysis.py <path to this folder>`
4. Validation: download the UNOSAT shapefile zip (HDX dataset 007de930-02e7-4b32-8a6c-774c86eb2c8f) into `data/raw/`, export the JRC permanent-water layer (`scripts/gee/08_export_permanent_water.js`), then run `python scripts/python/P1_09_unosat_comparison.py <path to this folder>`

## Important limitations

Observed flood extent, not depth. Flooded buildings are not captured by radar change detection. Population is a modelled 2020 estimate. Exposure is not the same as impact. See [DATA_QUALITY.md](DATA_QUALITY.md).

## Data sources

Copernicus Sentinel-1 (ESA), WorldPop 2020, ESA WorldCover 2021, JRC Global Surface Water, Copernicus DEM GLO-30, FAO GAUL 2015. Processing in Google Earth Engine and Python.

Author: Joseph Muhoro Mwangi. See LICENSE.
