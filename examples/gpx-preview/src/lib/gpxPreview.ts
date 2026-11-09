import { distanceMeters, isValidLatLng } from './geo';
import { parseXml, type XmlNode } from './xmlLite';

type Position = [longitude: number, latitude: number];
type Point = { lat: number; lng: number; elevation?: number };
type Feature = {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: Position } | { type: 'LineString'; coordinates: Position[] };
  properties: { name: string | null; source: 'track' | 'route'; distanceMeters: number; ascentMeters: number | null };
};
export type GpxPreview = { type: 'FeatureCollection'; features: Feature[] };

const GPX_NS = 'http://www.topografix.com/GPX/1/1';
const elements = (node: XmlNode, name: string) => node.children.filter((child) => child.ns === GPX_NS && child.name === name);

function decimal(value: string | undefined, field: string): number {
  const text = value?.trim() ?? '';
  const number = Number(text);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) || !Number.isFinite(number)) {
    throw new SyntaxError(`GPX の ${field} に有限の十進数が必要です`);
  }
  return number;
}

function parsePoint(node: XmlNode): Point {
  const lat = decimal(node.attrs.lat, 'lat');
  const lng = decimal(node.attrs.lon, 'lon');
  if (!isValidLatLng({ lat, lng }) || lng === 180) throw new RangeError('GPX の座標が範囲外です');
  const elevation = elements(node, 'ele')[0];
  return { lat, lng, elevation: elevation ? decimal(elevation.text, 'ele') : undefined };
}

function toFeature(nodes: XmlNode[], name: string | null, source: Feature['properties']['source']): Feature {
  const points = nodes.map(parsePoint);
  const coordinates = points.map((point): Position => [point.lng, point.lat]);
  let distance = 0;
  let ascent = 0;
  let hasElevation = true;
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const next = points[i];
    if (Math.abs(next.lng - prev.lng) > 180) throw new RangeError('日付変更線をまたぐ区間はプレビューできません');
    distance += distanceMeters(prev, next);
    if (prev.elevation === undefined || next.elevation === undefined) hasElevation = false;
    else ascent += Math.max(0, next.elevation - prev.elevation);
  }
  if (!Number.isFinite(ascent)) throw new RangeError('GPX の累積上昇が数値範囲外です');
  return {
    type: 'Feature',
    geometry: coordinates.length === 1
      ? { type: 'Point', coordinates: coordinates[0] }
      : { type: 'LineString', coordinates },
    properties: { name, source, distanceMeters: distance, ascentMeters: hasElevation ? ascent : null },
  };
}

/** GPX 1.1 の経路とトラックを、区間ごとの GeoJSON に変換する。測位が途切れた区間の間には線を引かない。 */
export function previewGpx(xml: string): GpxPreview {
  const root = parseXml(xml);
  if (root.name !== 'gpx' || root.ns !== GPX_NS || root.attrs.version !== '1.1') {
    throw new SyntaxError('GPX 1.1 のルート要素が必要です');
  }
  const features: Feature[] = [];
  for (const route of elements(root, 'rte')) {
    const points = elements(route, 'rtept');
    if (points.length > 0) features.push(toFeature(points, elements(route, 'name')[0]?.text ?? null, 'route'));
  }
  for (const track of elements(root, 'trk')) {
    const name = elements(track, 'name')[0]?.text ?? null;
    for (const segment of elements(track, 'trkseg')) {
      const points = elements(segment, 'trkpt');
      if (points.length > 0) features.push(toFeature(points, name, 'track'));
    }
  }
  if (features.length === 0) throw new SyntaxError('GPX に経路点またはトラック点がありません');
  return { type: 'FeatureCollection', features };
}
