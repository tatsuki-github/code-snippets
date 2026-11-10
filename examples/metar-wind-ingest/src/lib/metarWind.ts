export function parseMetarSurfaceWind(report: string) {
  const parts = report.trim().split(/\s+/);
  if (parts[0] === 'METAR' || parts[0] === 'SPECI') parts.shift();
  if (parts[0] === 'COR') parts.shift();
  const station = parts.shift(), time = parts.shift();
  if (!station || !/^[A-Z0-9]{4}$/.test(station) || !time ||
      !/^(?:0[1-9]|[12]\d|3[01])(?:[01]\d|2[0-3])[0-5]\dZ$/.test(time)) throw new SyntaxError('Invalid METAR station or time');
  while (parts[0] === 'AUTO' || parts[0] === 'COR') parts.shift();
  const wind = /^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS|KMH)$/.exec(parts[0] ?? '');
  if (!wind) throw new SyntaxError('Missing or invalid METAR wind');
  const [, rawDirection, rawSpeed, rawGust, unit] = wind;
  const direction = rawDirection === 'VRB' ? null : Number(rawDirection);
  const speed = Number(rawSpeed);
  const gust = rawGust === undefined ? null : Number(rawGust);
  if ((direction !== null && direction > 360) || (direction === 0) !== (speed === 0) ||
      (gust !== null && gust <= speed)) throw new SyntaxError('Invalid METAR wind values');
  const variable = /^(\d{3})V(\d{3})$/.exec(parts[1] ?? '');
  const range = variable ? variable.slice(1).map(Number) : null;
  if (range && range.some((n) => n < 1 || n > 360)) throw new SyntaxError('Invalid METAR wind range');
  return { station, time, direction, speed, gust, unit, range };
}
