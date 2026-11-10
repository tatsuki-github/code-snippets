import { auditLocale } from './localeAudit';

console.log(auditLocale({ welcome: 'Hello {{name}}' }, { welcome: 'こんにちは {{-name}}' }));
