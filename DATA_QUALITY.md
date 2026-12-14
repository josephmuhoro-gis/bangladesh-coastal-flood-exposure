# Data quality notes - Project 1: Coastal Bangladesh flood exposure

Study area: Noakhali, Feni and Lakshmipur districts. Event: August 2024 floods. Product: observed flood extent, people and cropland on flooded land, and a 1 km priority screening.

## Checks that were run

| Check | Result |
|---|---|
| Flooded area in the district table against the 10 m flood raster | 51,626 ha against 51,675 ha (0.1% difference); file `data/processed/qa_flood_area_check.csv` |
| Total population in the three districts against the Earth Engine WorldPop total | 6,077,593 against 6,077,535 |
| District flooded people add up to the 1 km grid total | 545,481 in both |
| Flood raster values | Only 0 and 1, no gaps |
| Independent comparison with UNOSAT's Sentinel-1 flood extent (FL20240825BGD) | 93% of the flooded cropland and built-up area mapped here is also flooded in UNOSAT's map; this analysis captures 46% of UNOSAT's flooded area (see below); file `data/processed/validation_unosat_comparison.csv` |
| Threshold sensitivity, orbit coverage and land-mask tests | Scripts `03` to `06` in `scripts/gee/` |

## Comparison with UNOSAT

UNOSAT's flood extent for this event (code FL20240825BGD, Sentinel-1 images from 18 to 26 August and 28 August to 4 September 2024, machine-learning model, preliminary and not field-validated) was used as an independent reference. Both maps were compared on cropland and built-up land inside the three districts, with permanent water removed. Script: `scripts/python/P1_09_unosat_comparison.py`; map: `maps/P1_map4_unosat_comparison.png`.

| | This analysis | UNOSAT (cumulative) | Both |
|---|---:|---:|---:|
| Flooded area (ha) | 49,558 | 99,358 | 45,898 |

- **93% of the area this analysis maps as flooded is also flooded in UNOSAT's map** (Feni 97%, Lakshmipur 89%, Noakhali 92%). Where this analysis says flooded, an independent product agrees.
- **This analysis captures 46% of UNOSAT's flooded area** (Feni 66%, Lakshmipur 56%, Noakhali 30%). Intersection over union 45%, F1 score 62%.
- **Reading the result:** this flood map is a conservative extent. People and cropland counted as exposed in this repository are lower bounds, not a full count of what was flooded. Noakhali is the weakest district; most of the area UNOSAT maps there and this analysis does not lies in the centre of the district.
- **Likely reasons for the difference** (not tested separately): UNOSAT used images across a longer window than the after-dates used here (21 to 30 August), a machine-learning model instead of fixed thresholds (-16 dB, 3 dB drop), and does not apply the 30 m median filter or the steep-terrain and land-cover masks used here. Parts of the study area may also be seen by fewer of the four tracks used here.
- The comparison is between two satellite products. It shows consistency and a systematic difference in coverage. It is not an accuracy assessment against ground observations.

## How the numbers are built

- Flood extent comes from Sentinel-1 VV backscatter. Four same-orbit before and after pairs were combined: orbit 150 (11 to 23 August), orbit 114 (9 to 21 August), orbit 41 (16 to 28 August) and orbit 77 (18 to 30 August 2024). A pixel is flooded when the after image is below -16 dB and has dropped by more than 3 dB. A 30 m median filter reduces speckle. A track adds nothing where it does not cover.
- Removed from the flood map: permanent water (JRC occurrence of 80% or more), slopes of 5 degrees or more, and land cover that is not tree, shrub, grass, crop or built-up (this removes open water, wetland, mangrove and bare ground).
- People are counted with WorldPop 2020 at 100 m. The share of each 100 m cell that is flooded is measured from the 10 m flood map, and the people in the cell are multiplied by that share.
- Cropland comes from ESA WorldCover 2021 (class 40) at 10 m.
- Women 15 to 49, children under 5 and people over 65 come from the WorldPop age-sex bands.

## Limitations to keep in mind

- The flood map shows observed extent, not water depth or duration. It is conservative compared with UNOSAT's extent (see the comparison above), so exposure figures are lower bounds.
- Radar change detection does not capture flooding inside dense built-up areas, so flooded buildings are almost certainly under-counted. WorldCover shows only 8 ha of built-up land as flooded out of 3,864 ha in the study area. For this reason built-up land is not part of the priority index.
- WorldPop is a modelled estimate for 2020 and spreads people evenly within each 100 m cell. It shows where people are likely to live, not a census. Results are most reliable summed over many cells and less reliable for a single cell.
- "People on flooded land" is exposure, not a count of people affected, displaced or harmed.
- Water that had already receded before an image was taken, and flooding under thick vegetation, may be missed.
- The 1 km priority index ranks areas for targeting assessments. It is a screening tool and is not a damage or needs estimate.
- Wetland and mangrove land cover is excluded from the flood map on purpose, because tidal and river water changes there are not flooding. Flooded land in those classes is therefore not counted.
