import { composeAddressee, stripHonorific } from './addressee';

console.log(composeAddressee({ organization: '株式会社サンプル', department: '営業部', title: '部長', person: '山田太郎' }).lines);
// ['株式会社サンプル', '営業部', '部長 山田太郎 様']
console.log(composeAddressee({ organization: '株式会社サンプル', department: '経理部' }).oneLine); // 株式会社サンプル 経理部 御中
console.log(composeAddressee({ organization: '株式会社サンプル', person: '山田太郎様' }).lines.at(-1)); // 山田太郎 様（様が重ならない）
console.log(stripHonorific('山田太郎様')); // { name: '山田太郎', honorific: '様' }
