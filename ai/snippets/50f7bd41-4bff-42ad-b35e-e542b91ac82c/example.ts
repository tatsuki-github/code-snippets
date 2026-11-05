import { isMobilePhone, parsePhone, toE164 } from './jpPhone';

console.log(parsePhone('０９０（１２３４）５６７８')); // { digits: '09012345678', kind: 'mobile', formatted: '090-1234-5678' }
console.log(isMobilePhone('03-1234-5678')); // false
console.log(toE164('090-1234-5678')); // +819012345678（SMS 認証用）
