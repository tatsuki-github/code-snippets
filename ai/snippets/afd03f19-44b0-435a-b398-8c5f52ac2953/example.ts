import { fromWareki, toWareki } from './wareki';

console.log(toWareki('2019-05-01').text); // 令和元年5月1日
console.log(toWareki('2019-04-30').text); // 平成31年4月30日
console.log(fromWareki('R6.5.1')); // 2024-05-01
console.log(fromWareki('昭和６４年１月７日')); // 1989-01-07
