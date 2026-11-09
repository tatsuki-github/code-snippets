import { auditToMarkdown, auditWxr } from './wpMigrationAudit';
import { parseWxr } from './wxrParse';

const wxr = parseWxr(`<rss xmlns:wp="http://wordpress.org/export/1.2/" xmlns:content="http://purl.org/rss/1.0/modules/content/"><channel><title>日記</title><link>https://blog.example.com</link><wp:base_site_url>https://blog.example.com</wp:base_site_url>
<item><title>x</title><link>https://blog.example.com/x/</link><wp:post_id>1</wp:post_id><wp:post_name>%e6%97%a5%e8%a8%98</wp:post_name><wp:status>private</wp:status><wp:post_type>post</wp:post_type>
<content:encoded><![CDATA[[contact-form-7 id=5]<!-- wp:latest-posts {"postsToShow":3} /-->]]></content:encoded></item></channel></rss>`);
const audit = auditWxr(wxr);
console.log(audit.risks.map((r) => `${r.level} ${r.code} ${r.count}`)); // high dynamic_blocks 1 / high status_downgrade 1 / high slug_encoded 1 / medium shortcodes_unhandled 1
console.log(auditToMarkdown(audit).split('\n').slice(0, 3).join('\n'));
