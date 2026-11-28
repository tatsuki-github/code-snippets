import { canonicalEmail, isDisposable, uniqueKey } from './emailNormalize';

// 会員登録: 同じ人の重複登録を止める（保存は元の綴りのまま）
const key = uniqueKey('Taro.Yamada+news@Gmail.com'); // 'taroyamada@gmail.com'
console.log(key === uniqueKey('taro.yamada@googlemail.com')); // true
console.log(canonicalEmail('Taro@Example.COM')); // 'Taro@example.com'
console.log(isDisposable('x@mail.tempmail.example', ['tempmail.example'])); // true
