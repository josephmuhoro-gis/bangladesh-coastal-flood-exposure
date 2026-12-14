/**
 * Project 1 - Phase 4 inputs: exposure layers exported as GeoTIFF
 * Study area: Noakhali, Feni, Lakshmipur (coastal Bangladesh)
 *
 * Exports, for the three districts:
 *   worldpop_groups_2020_100m : WorldPop 2020 100 m age-sex estimates summed into four bands
 *                               (pop_total, women_15_49, children_u5, people_65plus)
 *   worldcover_landuse_10m    : ESA WorldCover 2021 at 10 m, 1 = cropland, 2 = built-up
 * Exposure is then calculated from the 10 m flood map (flood_union_land_aug2024.tif, script 05)
 * in scripts/python/P1_08_exposure_analysis.py.
 */
var aoiFc = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']));
var aoi = aoiFc.geometry();
Map.centerObject(aoi, 9);

var ps = ee.ImageCollection('WorldPop/GP/100m/pop_age_sex')
  .filter(ee.Filter.eq('country', 'BGD')).filter(ee.Filter.eq('year', 2020)).mosaic().unmask(0);
var women1549 = ps.select(['F_15', 'F_20', 'F_25', 'F_30', 'F_35', 'F_40', 'F_45']).reduce(ee.Reducer.sum());
var under5 = ps.select(['M_0', 'M_1', 'F_0', 'F_1']).reduce(ee.Reducer.sum());
var over65 = ps.select(['M_65', 'M_70', 'M_75', 'M_80', 'F_65', 'F_70', 'F_75', 'F_80']).reduce(ee.Reducer.sum());
var popImg = ee.Image.cat([
  ps.select('population').rename('pop_total'),
  women1549.rename('women_15_49'),
  under5.rename('children_u5'),
  over65.rename('people_65plus')
]).toFloat();

var wc = ee.Image('ESA/WorldCover/v200/2021').select('Map');
var landUse = wc.eq(40).multiply(1).add(wc.eq(50).multiply(2)).toByte().rename('landuse'); // 1 = cropland, 2 = built-up

Map.addLayer(landUse.clip(aoi).selfMask(), {min: 1, max: 2, palette: ['#e3c16f', '#cc0000']}, 'Cropland / built-up');

Export.image.toDrive({
  image: popImg, description: 'worldpop_groups_2020_100m', folder: 'gis_portfolio_p1',
  region: aoi, scale: 100, crs: 'EPSG:4326', maxPixels: 1e10
});
Export.image.toDrive({
  image: landUse, description: 'worldcover_landuse_10m', folder: 'gis_portfolio_p1',
  region: aoi, scale: 10, crs: 'EPSG:4326', maxPixels: 1e10
});
