/**
 * Project 1 - Phase 3, Test 3: threshold sensitivity
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 * Pair: orbit 114, 2024-08-09 (before) -> 2024-08-21 (after), full coverage
 *
 * Purpose: show how much the flood result depends on the two thresholds
 * (water level in dB, and required backscatter drop). The spread between
 * settings is reported as a sensitivity range, not hidden.
 *
 * Output: one list of [setting, flood_ha, people_exposed] in the Console.
 */

var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

var ORBIT = 114;
var BEFORE_DATE = '2024-08-09';
var AFTER_DATE = '2024-08-21';
var SLOPE_MAX = 5;
var PERM_OCC = 80;

function scene(dateStr) {
  var d = ee.Date(dateStr);
  return ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(d, d.advance(1, 'day'))
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start', ORBIT))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV').mosaic().focal_median(30, 'circle', 'meters').clip(aoi);
}
var before = scene(BEFORE_DATE);
var after = scene(AFTER_DATE);
var dropImg = before.subtract(after);

var permWater = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0).gte(PERM_OCC);
var slope = ee.Terrain.slope(ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic());
var base = permWater.not().and(slope.lt(SLOPE_MAX));

var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'BGD')).filter(ee.Filter.eq('year', 2020))
  .mosaic().rename('pop');
var areaHa = ee.Image.pixelArea().divide(10000);

function summarise(label, flood) {
  var f = flood.and(base);
  var s = ee.Image.cat([areaHa.updateMask(f).rename('ha'), pop.updateMask(f).rename('pop')])
    .reduceRegion({reducer: ee.Reducer.sum(), geometry: aoi, scale: 100,
                   maxPixels: 1e10, tileScale: 4});
  return ee.Feature(null, {label: label, flood_ha: s.get('ha'), pop_exposed: s.get('pop')});
}

var rows = [];
[-18, -16, -14, -12].forEach(function(w) {
  [1, 2, 3, 4].forEach(function(d) {
    rows.push(summarise('water<' + w + ' dB, drop>' + d + ' dB',
      after.lt(w).and(dropImg.gt(d))));
  });
});
// Alternative definition: open water after AND not open water before
rows.push(summarise('NEW WATER: after<-16, before>=-16', after.lt(-16).and(before.gte(-16))));
// Upper bound: all open water after (includes pre-existing wet land)
rows.push(summarise('ALL WATER: after<-16 (upper bound)', after.lt(-16)));

var table = ee.FeatureCollection(rows);
print('Sensitivity [setting, flood_ha, people exposed]:',
  table.reduceColumns({reducer: ee.Reducer.toList(3),
    selectors: ['label', 'flood_ha', 'pop_exposed']}).get('list'));
