import { writeSitemapXml } from './sitemapXml';

console.log(writeSitemapXml('https://example.com', [{ url: 'https://example.com/', lastModified: '2026-11-08' }]));
