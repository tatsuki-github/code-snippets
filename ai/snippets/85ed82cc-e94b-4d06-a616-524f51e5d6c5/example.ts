import { makeBulkUpsertCsv } from './salesforceBulkUpsert';

console.log(makeBulkUpsertCsv({
  object: 'Account', externalIdField: 'CRM_Key__c', fields: ['CRM_Key__c', 'Name'],
  rows: [{ CRM_Key__c: '0007', Name: '営業, 第一' }],
}));
