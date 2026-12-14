/**
 * Project 1 - validation input: permanent water (JRC Global Surface Water occurrence >= 80%)
 * Exported on the same 10 m grid as the flood map so it can be removed from UNOSAT water before comparison.
 */
var aoi = ee.FeatureCollection('FAO/GAUL/2015/level2')
  .filter(ee.Filter.eq('ADM0_NAME', 'Bangladesh'))
  .filter(ee.Filter.inList('ADM2_NAME', ['Noakhali', 'Feni', 'Lakshmipur']))
  .geometry();
Map.centerObject(aoi, 9);

var permWater = ee.Image('JRC/GSW1_4/GlobalSurfaceWater').select('occurrence')
  .unmask(0).gte(80).toByte().rename('perm_water');

Map.addLayer(permWater.clip(aoi).selfMask(), {palette: ['#0000ff']}, 'Permanent water (JRC >= 80%)');

Export.image.toDrive({
  image: permWater, description: 'jrc_permanent_water_10m', folder: 'gis_portfolio_p1',
  region: aoi, scale: 10, crs: 'EPSG:4326', maxPixels: 1e10
});
