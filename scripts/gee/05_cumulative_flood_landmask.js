/**
 * Project 1 - Phase 3, Test 4: cumulative flood extent with a land mask
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 *
 * Pair A: orbit 114, 2024-08-09 -> 2024-08-21  (flood onset)
 * Pair B: orbit 77,  2024-08-18 -> 2024-08-30  (later, receding)
 * U     : union of A and B (cumulative extent, like-for-like with UNOSAT)
 *
 * Land mask: keeps ESA WorldCover classes tree cover (10), shrubland (20),
 * grassland (30), cropland (40) and built-up (50). Removes permanent water (80),
 * herbaceous wetland (90), mangroves (95), bare/sparse (60), snow (70).
 * Reason: Pair B showed large flood-like patches on estuary margins and tidal
 * flats that are river/tide changes, not flooding.
 *
 * Every scenario is computed both WITHOUT (_all) and WITH (_land) the mask.
 * All scenarios are summed in ONE reduceRegions call.
 */

var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

// ---------- Parameters (record in methodology_log.md) ----------
var WATER_DB = -16;
var DROP_DB = 3;
var SLOPE_MAX = 5;
var PERM_OCC = 80;

function scene(orbit, dateStr) {
  var d = ee.Date(dateStr);
  return ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(d, d.advance(1, 'day'))
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start', orbit))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV').mosaic().focal_median(30, 'circle', 'meters').clip(aoi);
}
function pairFlood(orbit, beforeDate, afterDate) {
  var before = scene(orbit, beforeDate);
  var after = scene(orbit, afterDate);
  return after.lt(WATER_DB).and(before.subtract(after).gt(DROP_DB)).unmask(0);
}
var floodA = pairFlood(114, '2024-08-09', '2024-08-21');
var floodB = pairFlood(77, '2024-08-18', '2024-08-30');

// ---------- Masks ----------
var permWater = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0).gte(PERM_OCC);
var slope = ee.Terrain.slope(ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic());
var base = permWater.not().and(slope.lt(SLOPE_MAX));

var wc = ee.Image('ESA/WorldCover/v200/2021').select('Map');
var land = wc.remap([10, 20, 30, 40, 50], [1, 1, 1, 1, 1], 0).gt(0);
var cropland = wc.eq(40);

var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'BGD')).filter(ee.Filter.eq('year', 2020))
  .mosaic();
var areaHa = ee.Image.pixelArea().divide(10000);

// ---------- Scenarios ----------
var scen = {
  'A_all':  floodA.and(base),
  'B_all':  floodB.and(base),
  'U_all':  floodA.or(floodB).and(base),
  'A_land': floodA.and(base).and(land),
  'B_land': floodB.and(base).and(land),
  'U_land': floodA.or(floodB).and(base).and(land)
};
var names = ['A_all', 'B_all', 'U_all', 'A_land', 'B_land', 'U_land'];

var bands = [];
names.forEach(function(n) {
  var f = scen[n];
  bands.push(areaHa.updateMask(f).rename(n + '_ha'));
  bands.push(pop.updateMask(f).rename(n + '_pop'));
  bands.push(areaHa.updateMask(f.and(cropland)).rename(n + '_crop'));
});

var stats = ee.Image.cat(bands).reduceRegions({
  collection: aoiFc, reducer: ee.Reducer.sum(), scale: 100, tileScale: 4
});

// ---------- Print results ----------
print('Running... results appear below in a minute or two.');
stats.evaluate(function(fc, err) {
  if (err) { print('Error:', err); return; }
  print('--- TOTALS (A=orbit114 Aug21, B=orbit77 Aug30, U=union; all=no land mask, land=land mask) ---');
  names.forEach(function(n) {
    var ha = 0, pp = 0, cr = 0;
    fc.features.forEach(function(ft) {
      ha += ft.properties[n + '_ha']; pp += ft.properties[n + '_pop']; cr += ft.properties[n + '_crop'];
    });
    print(n + ' | flood ha: ' + Math.round(ha) + ' | people: ' + Math.round(pp) + ' | cropland ha: ' + Math.round(cr));
  });
  print('--- BY DISTRICT [flood ha / people / cropland ha] ---');
  fc.features.forEach(function(ft) {
    var p = ft.properties;
    names.forEach(function(n) {
      print(p.ADM2_NAME + ' ' + n + ' | ' + Math.round(p[n + '_ha']) + ' / ' +
            Math.round(p[n + '_pop']) + ' / ' + Math.round(p[n + '_crop']));
    });
  });
});

// ---------- Map ----------
Map.addLayer(floodA.and(base).selfMask(), {palette: ['#00bfff']}, 'A: Aug 21 (no land mask)', false);
Map.addLayer(floodB.and(base).selfMask(), {palette: ['#ff8c00']}, 'B: Aug 30 (no land mask)', false);
Map.addLayer(scen['U_land'].selfMask(), {palette: ['#0000ff']}, 'Union A+B, land mask');
Map.addLayer(aoiFc.style({color: 'black', fillColor: '00000000', width: 1.5}), {}, 'Districts');

// ---------- Exports (run from the Tasks tab) ----------
Export.image.toDrive({
  image: scen['U_land'].toByte(),
  description: 'flood_union_land_aug2024',
  folder: 'gis_portfolio_p1',
  region: aoi, scale: 10, maxPixels: 1e10
});
Export.table.toDrive({
  collection: stats, description: 'district_stats_scenarios',
  folder: 'gis_portfolio_p1', fileFormat: 'CSV'
});
