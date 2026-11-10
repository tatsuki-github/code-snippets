import { parseXml, type XmlNode } from './xmlLite';

export function summarizeJUnitReports(reports: readonly string[]) {
  const counts = { passed: 0, failed: 0, errors: 0, skipped: 0 };
  const isSuite = (node: XmlNode) => node.name === 'testsuite' || node.name === 'testsuites';
  for (const report of reports) {
    const root = parseXml(report);
    if (!isSuite(root)) throw new TypeError('Invalid JUnit root element');
    const suites = [root];
    while (suites.length) {
      for (const node of suites.pop()!.children) {
        if (isSuite(node)) suites.push(node);
        if (node.name !== 'testcase') continue;
        if (node.children.some((child) => child.name === 'error')) counts.errors++;
        else if (node.children.some((child) => child.name === 'failure')) counts.failed++;
        else if (node.children.some((child) => child.name === 'skipped')) counts.skipped++;
        else counts.passed++;
      }
    }
  }
  const total = counts.passed + counts.failed + counts.errors + counts.skipped;
  return { ...counts, total, ok: counts.passed > 0 && counts.failed + counts.errors === 0 };
}
