import { score } from './cvss';

console.log(score('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H/A:H')); // 9.8 critical
console.log(score('CVSS:3.1/AV:N/AC:L/PR:N/UI:R/S:C/C:L/I:L/A:N').score); // 6.1(反射型 XSS)
try { score('CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:H'); } catch (e) { console.log((e as Error).message); } // missing metric: A
