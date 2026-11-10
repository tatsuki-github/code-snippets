function coordinate(value: string, direction: string, longitude: boolean) {
  const digits = longitude ? 3 : 2;
  const maximum = longitude ? 180 : 90;
  if (!new RegExp('^\\d{' + (digits + 2) + '}(?:\\.\\d+)?$').test(value) ||
      !(longitude ? /^[EW]$/ : /^[NS]$/).test(direction)) throw new SyntaxError('Invalid GGA coordinate');
  const degrees = Number(value.slice(0, digits));
  const minutes = Number(value.slice(digits));
  if (minutes >= 60 || degrees > maximum || (degrees === maximum && minutes !== 0)) throw new SyntaxError('Invalid GGA coordinate');
  const result = degrees + minutes / 60;
  return result && (direction === 'S' || direction === 'W') ? -result : result;
}

export function decodeNmeaGga(sentence: string) {
  const match = /^\$([\x20-\x29\x2b-\x7e]+)\*([a-f0-9]{2})(?:\r?\n)?$/i.exec(sentence);
  if (!match) throw new SyntaxError('Invalid GGA sentence');
  let checksum = 0;
  for (const char of match[1]) checksum ^= char.charCodeAt(0);
  if (checksum !== parseInt(match[2], 16)) throw new SyntaxError('Invalid GGA checksum');
  const [type, utc, lat, ns, lon, ew, rawFix, rawSat, , altitude, unit] = match[1].split(',');
  if (!/^[A-Z]{2}GGA$/.test(type) || !/^[0-8]$/.test(rawFix) || !/^\d{1,2}$/.test(rawSat) ||
      (utc !== '' && !/^(?:[01]\d|2[0-3])[0-5]\d(?:[0-5]\d|60)(?:\.\d+)?$/.test(utc))) {
    throw new SyntaxError('Invalid GGA fields');
  }
  const quality = Number(rawFix);
  const satellites = Number(rawSat);
  if (!quality) return { utc: utc || null, quality, satellites, position: null };
  if (!utc || unit !== 'M' || !/^[+-]?\d+(?:\.\d+)?$/.test(altitude) || !Number.isFinite(Number(altitude))) {
    throw new SyntaxError('Invalid GGA altitude or time');
  }
  return { utc, quality, satellites, position: { lat: coordinate(lat, ns, false), lon: coordinate(lon, ew, true), altitudeMeters: Number(altitude) } };
}
