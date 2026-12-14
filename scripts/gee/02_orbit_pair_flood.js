/**
 * Project 1 - Phase 3, Test 1: same-orbit before/after flood detection
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 *
 * Why: comparing the SAME orbit track before and after removes viewing-angle
 * differences, so a backscatter drop is far more likely to be real flooding.
 *
 * To test another pair, change ORBIT, BEFORE_DATE and AFTER_DATE only.
 * Pairs available from the scene list (12 days apart, same track):
 *   Orbit 150: 2024-08-11 -> 2024-08-23   <- start here
 *   Orbit 41 : 2024-08-16 -> 2024-08-28
 *   Orbit 77 : 2024-08-18 -> 2024-08-30
 * Output is OBSERVED FLOOD EXTENT, not flood depth.
 */

// ---------- 1. Study area ----------
var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

// ---------- 2. Parameters (record every change in methodology_log.md) ----------
var ORBIT = 150;
var BEFORE_DATE = '2024-08-11';
var AFTER_DATE = '2024-08-23';
var WATER_DB = -16;     // after-image VV below this = open water
var DROP_DB = 3;        // minimum drop (dB) from before to after
var SLOPE_MAX = 5;      // degrees
var PERM_OCC = 80;      // JRC occurrence % = permanent water

// ---------- 3. One-day scene collections for the chosen orbit ----------
function sceneCol(dateStr) {
  var d = ee.Date(dateStr);
  return ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(d, d.advance(1, 'day'))
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start', ORBIT))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV');
}
var beforeCol = sceneCol(BEFORE_DATE);
var afterCol = sceneCol(AFTER_DATE);
print('Tiles BEFORE (' + BEFORE_DATE + '):', beforeCol.size());
print('Tiles AFTER (' + AFTER_DATE + '):', afterCol.size());

function prep(col) {
  return col.mosaic().focal_median(30, 'circle', 'meters').clip(aoi);
}
var before = prep(beforeCol);
var after = prep(afterCol);
var drop = before.subtract(after).rename('drop_db');

// ---------- 4. Coverage check (share of study area the image actually covers) ----------
function coverage(img) {
  return img.mask().reduceRegion({
    reducer: ee.Reducer.mean(), geometry: aoi, scale: 200, maxPixels: 1e9
  }).get('VV');
}
print('Coverage BEFORE (1 = full):', coverage(before));
print('Coverage AFTER (1 = full):', coverage(after));

// ---------- 5. Masks and flood extent ----------
var gsw = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0);
var permWater = gsw.gte(PERM_OCC);
var slope = ee.Terrain.slope(ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic());

var flood = after.lt(WATER_DB)
  .and(drop.gt(DROP_DB))
  .and(permWater.not())
  .and(slope.lt(SLOPE_MAX))
  .selfMask()
  .rename('flood');

// ---------- 6. Exposure statistics per district ----------
var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'BGD'))
  .filter(ee.Filter.eq('year', 2020))
  .mosaic().rename('pop');
var cropland = ee.Image('ESA/WorldCover/v200/2021').select('Map').eq(40);
var areaHa = ee.Image.pixelArea().divide(10000);

var stack = pop.rename('pop_total')
  .addBands(pop.updateMask(flood.gt(0)).rename('pop_exposed'))
  .addBands(areaHa.updateMask(flood.gt(0)).rename('flood_ha'))
  .addBands(areaHa.updateMask(flood.gt(0).and(cropland)).rename('cropland_flooded_ha'));

var stats = stack.reduceRegions({
  collection: aoiFc, reducer: ee.Reducer.sum(), scale: 100, tileScale: 4
}).select(['ADM2_NAME', 'pop_total', 'pop_exposed', 'flood_ha', 'cropland_flooded_ha']);

print('Orbit ' + ORBIT + ' ' + BEFORE_DATE + ' -> ' + AFTER_DATE + ' district stats:', stats);
print('TOTAL flood ha:', stats.aggregate_sum('flood_ha'));
print('TOTAL people in flood extent:', stats.aggregate_sum('pop_exposed'));
print('TOTAL cropland flooded ha:', stats.aggregate_sum('cropland_flooded_ha'));

// ---------- 7. Map layers ----------
Map.addLayer(before, {min: -25, max: 0}, 'VV before ' + BEFORE_DATE, false);
Map.addLayer(after, {min: -25, max: 0}, 'VV after ' + AFTER_DATE, false);
Map.addLayer(drop, {min: -2, max: 8, palette: ['white', 'yellow', 'red']}, 'Backscatter drop (dB)', false);
Map.addLayer(flood, {palette: ['#00bfff']}, 'Flood extent orbit ' + ORBIT + ' ' + AFTER_DATE);
Map.addLayer(aoiFc.style({color: 'black', fillColor: '00000000', width: 1.5}), {}, 'Districts');
