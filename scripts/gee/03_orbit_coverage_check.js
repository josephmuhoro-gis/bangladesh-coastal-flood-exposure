/**
 * Project 1 - Phase 3, Test 2: which Sentinel-1 scene covers which district?
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 *
 * Why: a single Sentinel-1 track only covers part of the study area.
 * Before comparing flood totals with UNOSAT, we must know which district
 * each scene actually sees. A value of 1 = fully covered, 0 = not covered.
 *
 * Candidate scenes come from the scene-date list printed earlier.
 */

var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

// [orbit, date, label]
var scenes = [
  [150, '2024-08-11', 'orbit 150  Aug 11 (before)'],
  [41,  '2024-08-16', 'orbit 41   Aug 16 (before)'],
  [77,  '2024-08-18', 'orbit 77   Aug 18 (before)'],
  [114, '2024-08-21', 'orbit 114  Aug 21 (flood onset)'],
  [150, '2024-08-23', 'orbit 150  Aug 23 (near peak?)'],
  [41,  '2024-08-28', 'orbit 41   Aug 28 (receding?)'],
  [77,  '2024-08-30', 'orbit 77   Aug 30 (receding?)'],
  [114, '2024-09-02', 'orbit 114  Sep 2'],
  [150, '2024-09-04', 'orbit 150  Sep 4'],
  [41,  '2024-09-09', 'orbit 41   Sep 9']
];

function sceneCol(orbit, dateStr) {
  var d = ee.Date(dateStr);
  return ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate(d, d.advance(1, 'day'))
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start', orbit))
    .filter(ee.Filter.listContains('transmitterReceiverPolarisation', 'VV'))
    .select('VV');
}

// Print district coverage (0-1) for every candidate scene
scenes.forEach(function(s) {
  var img = sceneCol(s[0], s[1]).mosaic();
  var cov = img.mask().reduceRegions({
    collection: aoiFc, reducer: ee.Reducer.mean(), scale: 200
  });
  var pairs = cov.reduceColumns({
    reducer: ee.Reducer.toList(2), selectors: ['ADM2_NAME', 'mean']
  }).get('list');
  print(s[2] + ' -> coverage [district, 0-1]:', pairs);
});

// Draw one approximate footprint outline per orbit
var outlines = {150: 'red', 41: 'blue', 77: 'green', 114: 'orange'};
[150, 41, 77, 114].forEach(function(o) {
  var col = ee.ImageCollection('COPERNICUS/S1_GRD')
    .filterBounds(aoi)
    .filterDate('2024-08-10', '2024-09-10')
    .filter(ee.Filter.eq('instrumentMode', 'IW'))
    .filter(ee.Filter.eq('relativeOrbitNumber_start', o));
  Map.addLayer(ee.FeatureCollection([ee.Feature(col.geometry().dissolve())])
    .style({color: outlines[o], fillColor: '00000000', width: 2}), {}, 'Footprint orbit ' + o);
});
Map.addLayer(aoiFc.style({color: 'black', fillColor: '00000000', width: 2}), {}, 'Districts');
