import { previewGpx } from './gpxPreview';

const xml = '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="example">'
  + '<rte><name>散策コース</name><rtept lat="32.8" lon="130.7"/><rtept lat="32.801" lon="130.7"/></rte></gpx>';
console.log(previewGpx(xml).features[0]); // LineString、距離は約 111 m
