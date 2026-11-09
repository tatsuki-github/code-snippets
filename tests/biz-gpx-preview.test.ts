import { describe, expect, it } from 'vitest';
import { previewGpx } from '../scripts/catalog/biz-library/gpxPreview';

const gpx = (body: string) => `<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="tests">${body}</gpx>`;

describe('previewGpx', () => {
  it('ルートと各トラック区間を分け、距離や上昇を区間単位で計算する', () => {
    const { features } = previewGpx(gpx(`
      <rte><name>予定</name><rtept lat="0" lon="0"/></rte>
      <trk><name>記録</name>
        <trkseg><trkpt lat="0" lon="0"><ele>0</ele></trkpt><trkpt lat="0.001" lon="0"><ele>5</ele></trkpt></trkseg>
        <trkseg/>
        <trkseg><trkpt lat="1" lon="1"><ele>30</ele></trkpt><trkpt lat="1.001" lon="1"><ele>28</ele></trkpt></trkseg>
      </trk>`));
    expect(features).toHaveLength(3);
    expect(features[0]).toMatchObject({ geometry: { type: 'Point', coordinates: [0, 0] }, properties: { name: '予定', source: 'route' } });
    expect(features[1]).toMatchObject({ geometry: { type: 'LineString', coordinates: [[0, 0], [0, 0.001]] }, properties: { name: '記録', source: 'track', ascentMeters: 5 } });
    expect(features[1].properties.distanceMeters).toBeCloseTo(111.195, 2);
    expect(features[2].properties).toMatchObject({ ascentMeters: 0 });
    expect(features[2].properties.distanceMeters).toBeCloseTo(111.195, 2);
  });

  it('接頭辞のある GPX を読み、外部名前空間の点を無視する', () => {
    const { features } = previewGpx(`<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1" xmlns:ext="urn:ext" version="1.1" creator="tests">
      <g:rte><ext:rtept/><g:rtept lat="1" lon="2"><g:ele>5</g:ele></g:rtept><g:rtept lat="2" lon="3"/></g:rte>
    </g:gpx>`);
    expect(features[0].geometry.coordinates).toEqual([[2, 1], [3, 2]]);
    expect(features[0].properties.ascentMeters).toBeNull();
  });

  it.each([
    ['<gpx version="1.1"/>', /ルート要素/],
    [gpx('<wpt lat="0" lon="0"/>'), /経路点またはトラック点/],
    [gpx('<rte><rtept lon="0"/></rte>'), /lat/],
    [gpx('<rte><rtept lat="91" lon="0"/></rte>'), /範囲外/],
    [gpx('<rte><rtept lat="0" lon="180"/></rte>'), /範囲外/],
    [gpx('<rte><rtept lat="0" lon="1e1"/></rte>'), /十進数/],
    [gpx('<rte><rtept lat="0" lon="179"/><rtept lat="0" lon="-179"/></rte>'), /日付変更線/],
    ['<!DOCTYPE gpx>' + gpx(''), /DOCTYPE/],
  ])('未対応または不正な入力を拒否する %#', (input, error) => {
    expect(() => previewGpx(input)).toThrow(error);
  });
});
