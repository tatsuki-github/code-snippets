import { buildGs1ProductLink } from './gs1ProductLink';

console.log(buildGs1ProductLink('https://brand.example.com', { gtin: '9520123456788', lot: 'LOT/24' }));
