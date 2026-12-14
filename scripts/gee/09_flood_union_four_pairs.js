/**
 * Project 1 - flood extent from four same-orbit Sentinel-1 pairs (final method)
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 *
 * Pairs (same relative orbit, before -> after, 12 days apart):
 *   orbit 150: 2024-08-11 -> 2024-08-23
 *   orbit 114: 2024-08-09 -> 2024-08-21
 *   orbit 41 : 2024-08-16 -> 2024-08-28
 *   orbit 77 : 2024-08-18 -> 2024-08-30
 * Flooded = after VV < -16 dB AND before - after > 3 dB (30 m focal median); union of the four pairs.
 * Removed: permanent water (JRC occurrence >= 80%), slope >= 5 deg, non-land WorldCover classes
 * (kept: tree 10, shrub 20, grass 30, crop 40, built-up 50). Where a track does not cover an area it adds nothing there.
 * Observed flood extent, not depth.
 */
var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

var WATER_DB = -16, DROP_DB = 3, SLOPE_MAX = 5, PERM_OCC = 80;

function scene(orbit, dateStr) {
  var d = ee.Date(dateStr);
  return ee.ImageCollection('COPERNICUS/S1_GRD').filterBounds(aoi).filterDate(d, d.advance(1, 'day'))
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start', orbit))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV').mosaic().focal_median(30, 'circle', 'meters').clip(aoi);
}
function pairFlood(orbit, b, a) {
  return scene(orbit, a).lt(WATER_DB).and(scene(orbit, b).subtract(scene(orbit, a)).gt(DROP_DB)).unmask(0);
}
var pairs = [
  [150, '2024-08-11', '2024-08-23'],
  [114, '2024-08-09', '2024-08-21'],
  [41,  '2024-08-16', '2024-08-28'],
  [77,  '2024-08-18', '2024-08-30']
];
var raw = pairs.map(function(p) { return pairFlood(p[0], p[1], p[2]); });
var union = raw.reduce(function(acc, f) { return acc.or(f); });

var permWater = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence').unmask(0).gte(PERM_OCC);
var slope = ee.Terrain.slope(ee.ImageCollection('COPERNICUS/DEM/GLO30').select('DEM').mosaic());
var wc = ee.Image('ESA/WorldCover/v200/2021').select('Map');
var land = wc.remap([10, 20, 30, 40, 50], [1, 1, 1, 1, 1], 0).gt(0);
var flood = union.and(permWater.not()).and(slope.lt(SLOPE_MAX)).and(land);

Map.addLayer(flood.selfMask(), {palette: ['#0000ff']}, 'Flood extent, four pairs');
Map.addLayer(aoiFc.style({color: 'black', fillColor: '00000000', width: 1.5}), {}, 'Districts');

Export.image.toDrive({
  image: flood.toByte(), description: 'flood_union4_land_aug2024', folder: 'gis_portfolio_p1',
  region: aoi, scale: 10, crs: 'EPSG:4326', maxPixels: 1e10
});
