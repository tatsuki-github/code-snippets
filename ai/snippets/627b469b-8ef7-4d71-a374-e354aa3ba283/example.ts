import { summarizeDmarcAggregate } from './dmarcAggregate';

const xml = '<feedback><report_metadata><report_id>demo</report_id><date_range><begin>1</begin><end>2</end></date_range></report_metadata>'
  + '<policy_published><domain>example.com</domain></policy_published><record><row><count>7</count>'
  + '<policy_evaluated><disposition>none</disposition><dkim>pass</dkim><spf>fail</spf></policy_evaluated></row></record></feedback>';
console.log(summarizeDmarcAggregate(xml)); // total: 7, aligned: 7
