# Data quality notes - Project 1: Coastal Bangladesh flood exposure

Study area: Noakhali, Feni and Lakshmipur districts. Event: August 2024 floods. Product: observed flood extent, people and cropland on flooded land, and a 1 km priority screening.

## Checks that were run

| Check | Result |
|---|---|
| Flooded area in the district table against the 10 m flood raster | 41,028 ha against 41,069 ha (0.1% difference); file `data/processed/qa_flood_area_check.csv` |
| Total population in the three districts against the Earth Engine WorldPop total | 6,077,593 against 6,077,535 |
| District flooded people add up to the 1 km grid total | 427,465 in both |
| Flood raster values | Only 0 and 1, no gaps, 4,456,133 flooded pixels at 10 m |
| Threshold sensitivity, orbit coverage and land-mask tests | Scripts `03` to `06` in `scripts/gee/` |

## How the numbers are built

- Flood extent comes from Sentinel-1 VV backscatter. Two orbit pairs were combined: orbit 114 (9 to 21 August 2024) and orbit 77 (18 to 30 August 2024). A pixel is flooded when the after image is below -16 dB and has dropped by more than 3 dB. A 30 m median filter reduces speckle.
- Removed from the flood map: permanent water (JRC occurrence of 80% or more), slopes of 5 degrees or more, and land cover that is not tree, shrub, grass, crop or built-up (this removes open water, wetland, mangrove and bare ground).
- People are counted with WorldPop 2020 at 100 m. The share of each 100 m cell that is flooded is measured from the 10 m flood map, and the people in the cell are multiplied by that share.
- Cropland comes from ESA WorldCover 2021 (class 40) at 10 m.
- Women 15 to 49, children under 5 and people over 65 come from the WorldPop age-sex bands.

## Limitations to keep in mind

- The flood map shows observed extent, not water depth or duration.
- Radar change detection does not capture flooding inside dense built-up areas, so flooded buildings are almost certainly under-counted. WorldCover shows only 7 ha of built-up land as flooded out of 3,864 ha in the study area. For this reason built-up land is not part of the priority index.
- WorldPop is a modelled estimate for 2020 and spreads people evenly within each 100 m cell. It shows where people are likely to live, not a census. Results are most reliable summed over many cells and less reliable for a single cell.
- "People on flooded land" is exposure, not a count of people affected, displaced or harmed.
- Water that had already receded before an image was taken, and flooding under thick vegetation, may be missed.
- The 1 km priority index ranks areas for targeting assessments. It is a screening tool and is not a damage or needs estimate.
- Wetland and mangrove land cover is excluded from the flood map on purpose, because tidal and river water changes there are not flooding. Flooded land in those classes is therefore not counted.
