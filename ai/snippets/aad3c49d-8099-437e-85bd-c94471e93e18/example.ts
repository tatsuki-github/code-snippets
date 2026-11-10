import { planLineRichMenuSwitch } from './lineRichMenuAlias';

console.log(planLineRichMenuSwitch({ aliasId: 'booking', desiredMenuId: 'richmenu-' + 'a'.repeat(32) }, 'tab=booking'));
