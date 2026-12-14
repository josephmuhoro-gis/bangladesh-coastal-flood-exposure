/**
 * Project 1 - Phase 3, Test 5: removing tidal flats with a stricter water-history mask
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 *
 * Problem: the cumulative flood union (land-masked) still includes a large
 * patch on the intertidal flat near Chairmen Ghat (southern Noakhali) and a
 * speckled strip along that shoreline. Those are tide/sediment, not flooding.
 *
 * Test: JRC Global Surface Water 'occurrence' = % of observations that were
 * open water (1984-2021). Pixels that are water often are treated as
 * regular water, not flood. We test cut-offs of 80, 40, 20 and 10 %.
 * Lower cut-off = stricter mask = more land removed.
 *
 * Flood definition is unchanged: orbit 114 pair (Aug 9->21) UNION orbit 77 pair
 * (Aug 18->30), water<-16 dB, drop>3 dB, slope<5, WorldCover land mask.
 */

var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 10);

var WATER_DB = -16;
var DROP_DB = 3;
var SLOPE_MAX = 5;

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
var floodU = pairFlood(114, '2024-08-09', '2024-08-21')
  .or(pairFlood(77, '2024-08-18', '2024-08-30'));

var occ = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0);
var slope = ee.Terrain.slope(ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic());
var wc = ee.Image('ESA/WorldCover/v200/2021').select('Map');
var land = wc.remap([10, 20, 30, 40, 50], [1, 1, 1, 1, 1], 0).gt(0);
var cropland = wc.eq(40);
var pop = ee.ImageCollection('WorldPop/GP/100m/pop')
  .filter(ee.Filter.eq('country', 'BGD')).filter(ee.Filter.eq('year', 2020))
  .mosaic();
var areaHa = ee.Image.pixelArea().divide(10000);

// One flood image per occurrence cut-off
var cuts = [80, 40, 20, 10];
var floods = {};
var bands = [];
cuts.forEach(function(t) {
  var f = floodU.and(occ.lt(t)).and(slope.lt(SLOPE_MAX)).and(land);
  floods['occ' + t] = f;
  bands.push(areaHa.updateMask(f).rename('occ' + t + '_ha'));
  bands.push(pop.updateMask(f).rename('occ' + t + '_pop'));
  bands.push(areaHa.updateMask(f.and(cropland)).rename('occ' + t + '_crop'));
});

var stats = ee.Image.cat(bands).reduceRegions({
  collection: aoiFc, reducer: ee.Reducer.sum(), scale: 100, tileScale: 4
});

print('Running... results appear below in a minute or two.');
stats.evaluate(function(fc, err) {
  if (err) { print('Error:', err); return; }
  print('--- TOTALS by occurrence cut-off (80 = current; lower = stricter) ---');
  cuts.forEach(function(t) {
    var n = 'occ' + t, ha = 0, pp = 0, cr = 0;
    fc.features.forEach(function(ft) {
      ha += ft.properties[n + '_ha']; pp += ft.properties[n + '_pop']; cr += ft.properties[n + '_crop'];
    });
    print('cut-off ' + t + ' | flood ha: ' + Math.round(ha) + ' | people: ' + Math.round(pp) +
          ' | cropland ha: ' + Math.round(cr));
  });
  print('--- BY DISTRICT [flood ha / people / cropland ha] ---');
  fc.features.forEach(function(ft) {
    cuts.forEach(function(t) {
      var p = ft.properties, n = 'occ' + t;
      print(p.ADM2_NAME + ' cut-off ' + t + ' | ' + Math.round(p[n + '_ha']) + ' / ' +
            Math.round(p[n + '_pop']) + ' / ' + Math.round(p[n + '_crop']));
    });
  });
});

// Map: blue = kept at cut-off 20; red = removed by cut-off 20 compared with 80
Map.addLayer(floods['occ20'].selfMask(), {palette: ['#0000ff']}, 'Kept at cut-off 20');
Map.addLayer(floods['occ80'].and(floods['occ20'].not()).selfMask(), {palette: ['#ff0000']},
  'REMOVED by cut-off 20 (vs 80)');
Map.addLayer(aoiFc.style({color: 'black', fillColor: '00000000', width: 1.5}), {}, 'Districts');
