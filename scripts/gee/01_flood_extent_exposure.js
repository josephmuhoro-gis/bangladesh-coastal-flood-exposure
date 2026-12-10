/**
 * Project 1 - Step 1: Sentinel-1 flood extent and first-pass exposure
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 * Event: August 2024 floods
 *
 * Method: change detection on Sentinel-1 VV backscatter (before vs after),
 * masking permanent water and steep terrain.
 * Output is OBSERVED FLOOD EXTENT - not flood depth or discharge.
 *
 * Run in the GEE Code Editor: https://code.earthengine.google.com/
 */

// ---------- 1. Study area ----------
// GAUL spellings can differ (e.g. "Laksmipur"). Run the print below and
// adjust the names list if fewer than 3 districts come back.
var districts = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'));
print('Check district names:', districts.aggregate_array('ADM2_NAME').sort());

var names = ['Noakhali', 'Feni', 'Laksmipur'];
var aoiFc = districts.filter(ee.Filter.inList('ADM2_NAME', names));
print('Districts found:', aoiFc.size());
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

// ---------- 2. Parameters (document these in methodology.md) ----------
var BEFORE = ['2024-08-01', '2024-08-15'];
var AFTER  = ['2024-08-22', '2024-08-31'];
var DIFF_THRESHOLD_DB = 3;     // minimum backscatter drop (dB)
var WATER_THRESHOLD_DB = -16;  // VV below this = open water (tune/validate)
var SLOPE_MAX_DEG = 5;         // ignore steep terrain (radar shadow)
var PERM_WATER_OCC = 80;       // JRC occurrence % treated as permanent water

// ---------- 3. Sentinel-1 composites ----------
function s1(range) {
  return ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(range[0], range[1])
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV')
    .median()
    .focal_median(30, 'circle', 'meters')  // light speckle reduction
    .clip(aoi);
}
var before = s1(BEFORE);
var after = s1(AFTER);
var diff = before.subtract(after).rename('drop_db');

// ---------- 4. Masks ----------
var gsw = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0);
var permWater = gsw.gte(PERM_WATER_OCC);

var dem = ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic();
var slope = ee.Terrain.slope(dem);

// ---------- 5. Flood extent ----------
var flood = after.lt(WATER_THRESHOLD_DB)          // water after
  .and(diff.gt(DIFF_THRESHOLD_DB))                // clear drop vs before
  .and(permWater.not())                           // exclude permanent water
  .and(slope.lt(SLOPE_MAX_DEG))                   // exclude steep terrain
  .selfMask()
  .rename('flood');

// ---------- 6. Exposure layers ----------
var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'BGD'))
  .filter(ee.Filter.eq('year', 2020))
  .mosaic().rename('pop');

var worldcover = ee.Image('ESA/WorldCover/v200/2021').select('Map');
var cropland = worldcover.eq(40).rename('cropland');  // class 40 = cropland

// ---------- 7. District statistics ----------
var areaHa = ee.Image.pixelArea().divide(10000);

var popExposed = pop.updateMask(flood.gt(0)).rename('pop_exposed');
var cropFloodHa = areaHa.updateMask(flood.gt(0).and(cropland)).rename('cropland_flooded_ha');
var floodHa = areaHa.updateMask(flood.gt(0)).rename('flood_ha');

var stack = pop.rename('pop_total')
  .addBands(popExposed)
  .addBands(floodHa)
  .addBands(cropFloodHa);

var stats = stack.reduceRegions({
  collection: aoiFc,
  reducer: ee.Reducer.sum(),
  scale: 100,        // matches WorldPop resolution; fine for district totals
  tileScale: 4
});
print('District exposure statistics:', stats.select(
  ['ADM2_NAME', 'pop_total', 'pop_exposed', 'flood_ha', 'cropland_flooded_ha']));

// ---------- 8. Visualisation ----------
Map.addLayer(before, {min: -25, max: 0}, 'S1 VV before', false);
Map.addLayer(after, {min: -25, max: 0}, 'S1 VV after', false);
Map.addLayer(permWater.selfMask(), {palette: ['#08306b']}, 'Permanent water', false);
Map.addLayer(flood, {palette: ['#00bfff']}, 'Flood extent (Aug 2024)');
Map.addLayer(pop.updateMask(pop.gt(0)), {min: 0, max: 50, palette: ['#ffffcc', '#fd8d3c', '#800026']}, 'WorldPop 2020', false);
Map.addLayer(aoiFc.style({color: 'black', fillColor: '00000000', width: 1.5}), {}, 'Districts');

// ---------- 9. Exports (run from the Tasks tab) ----------
Export.image.toDrive({
  image: flood.unmask(0).toByte(),
  description: 'flood_extent_aug2024',
  folder: 'gis_portfolio_p1',
  region: aoi,
  scale: 10,
  maxPixels: 1e10
});
Export.table.toDrive({
  collection: stats,
  description: 'district_exposure_stats',
  folder: 'gis_portfolio_p1',
  fileFormat: 'CSV'
});
