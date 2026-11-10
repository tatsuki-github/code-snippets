import { formatPrometheusText, type MetricFamily } from './prometheusText';

export function run(s: { metrics: MetricFamily[] }) {
  return { contentType: 'text/plain; version=0.0.4; charset=utf-8', text: formatPrometheusText(s.metrics) };
}
