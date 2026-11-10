export type MetricFamily = {
  name: string; type: 'counter' | 'gauge'; help?: string;
  samples: { value: number; labels?: Record<string, string> }[];
};

function escapeText(text: string) {
  if (typeof text !== 'string' || /[\x00-\x08\x0b-\x1f\x7f]/.test(text)) throw new TypeError('Invalid Prometheus text');
  return text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
}

export function formatPrometheusText(families: readonly MetricFamily[]): string {
  const lines: string[] = [];
  const names = new Set<string>();
  for (const family of families) {
    const { name, help, type } = family;
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) || names.has(name) || (type !== 'counter' && type !== 'gauge')) {
      throw new TypeError('Invalid or duplicate Prometheus metric family');
    }
    names.add(name);
    if (help !== undefined) lines.push('# HELP ' + name + ' ' + escapeText(help));
    lines.push('# TYPE ' + name + ' ' + type);
    const seen = new Set<string>();
    for (const { value, labels = {} } of family.samples) {
      if (!Number.isFinite(value) || (type === 'counter' && value < 0)) throw new TypeError('Invalid Prometheus metric value');
      const pairs = Object.keys(labels).sort().map((key) => {
        if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || key.startsWith('__')) throw new TypeError('Invalid Prometheus label name');
        return key + '="' + escapeText(labels[key]).replace(/"/g, '\\"') + '"';
      });
      const series = pairs.join(',');
      if (seen.has(series)) throw new TypeError('Duplicate Prometheus label set');
      seen.add(series);
      lines.push(name + (series ? '{' + series + '}' : '') + ' ' + value);
    }
  }
  return lines.length ? lines.join('\n') + '\n' : '';
}
