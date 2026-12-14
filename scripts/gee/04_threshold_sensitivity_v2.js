/**
 * Project 1 - Phase 3, Test 3 (v2): threshold sensitivity
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 * Pair: orbit 114, 2024-08-09 (before) -> 2024-08-21 (after), full coverage
 *
 * v2 fix: all settings are stacked as bands of ONE image and summed with ONE
 * reduceRegion call, so Earth Engine's "too many concurrent aggregations"
 * limit is not hit.
 *
 * Output: one line per setting in the Console: flood hectares and people exposed.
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
  .mosaic();
var areaHa = ee.Image.pixelArea().divide(10000);

// Build every setting as bands of one image
var labels = [];
var bandList = [];
function addSetting(label, flood) {
  var i = labels.length;
  var f = flood.and(base);
  labels.push(label);
  bandList.push(areaHa.updateMask(f).rename('ha_' + i));
  bandList.push(pop.updateMask(f).rename('pop_' + i));
}

[-18, -16, -14, -12].forEach(function(w) {
  [1, 2, 3, 4].forEach(function(d) {
    addSetting('water<' + w + ' dB, drop>' + d + ' dB', after.lt(w).and(dropImg.gt(d)));
  });
});
addSetting('NEW WATER: after<-16, before>=-16', after.lt(-16).and(before.gte(-16)));
addSetting('ALL WATER: after<-16 (upper bound)', after.lt(-16));

// ONE aggregation for everything
var sums = ee.Image.cat(bandList).reduceRegion({
  reducer: ee.Reducer.sum(),
  geometry: aoi,
  scale: 100,
  maxPixels: 1e10,
  tileScale: 4
});

print('Running sensitivity grid... results appear below in a minute or two.');
sums.evaluate(function(r, err) {
  if (err) { print('Error:', err); return; }
  labels.forEach(function(l, i) {
    print(l + '  |  flood ha: ' + Math.round(r['ha_' + i]) +
          '  |  people exposed: ' + Math.round(r['pop_' + i]));
  });
});
