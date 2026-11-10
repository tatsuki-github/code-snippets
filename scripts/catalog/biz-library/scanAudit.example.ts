import { auditBarcodeScans } from './scanAudit';

console.log(auditBarcodeScans(['001', '002'], [{ eventId: 'scan-1', barcode: '001' }])); // missing: ['002']
