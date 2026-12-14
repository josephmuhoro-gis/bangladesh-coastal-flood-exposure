# Data package - Coastal Bangladesh flood exposure, August 2024

CSV files with HXL hashtags in the second row. Coordinates are WGS 84 (EPSG:4326).

## district_exposure.csv
One row per district plus a total row.

| Column | Meaning |
|---|---|
| district | District name (FAO GAUL 2015) |
| area_ha | District area (ha) |
| flood_ha | Flooded land (ha) |
| pct_area_flooded | Share of district area flooded (%) |
| pop_total | Population, WorldPop 2020 |
| pop_flooded | People living on flooded land |
| pct_pop_flooded | Share of population on flooded land (%) |
| women_15_49_flooded | Women aged 15 to 49 on flooded land |
| children_u5_flooded | Children under 5 on flooded land |
| people_65plus_flooded | People aged 65 and over on flooded land |
| cropland_ha | Cropland (ESA WorldCover 2021, ha) |
| cropland_flooded_ha | Flooded cropland (ha) |
| pct_cropland_flooded | Share of cropland flooded (%) |

## grid_1km_priority.csv
One row per 1 km cell that contains flooded land (4,949 cells), cells inside the three districts only.

| Column | Meaning |
|---|---|
| cell_id | Cell identifier |
| lon_center, lat_center | Cell centre |
| pop_total | People in the cell (counted inside the districts) |
| pop_total_flooded | People on flooded land |
| vulnerable_flooded | Women 15 to 49, children under 5 and people 65+ on flooded land |
| cropland_ha_flooded | Flooded cropland (ha) |
| pct_cell_flooded | Share of the cell flooded (%) |
| priority_index | Mean percentile rank of people, vulnerable people, cropland and extent flooded (0 to 100) |
| tier | 1 = top 10%, 2 = up to the 70th percentile, 3 = the rest |

## priority_summary.csv
Headline counts for the priority screening.

## Caveats
Observed flood extent, not depth. Population is a modelled estimate. Exposure is not the same as impact. Flooded buildings are not captured by radar. See DATA_QUALITY.md in the repository root.
