import { amountOf, legalShares } from './inheritanceShare';

// 配偶者 + 子 3 人（うち 1 人は亡くなっていて、その子 2 人が代襲）
const shares = legalShares({
  spouse: { id: '配偶者' },
  children: [
    { id: '長男', alive: true }, { id: '長女', alive: true },
    { id: '次男', alive: false, descendants: [{ id: '孫A', alive: true }, { id: '孫B', alive: true }] },
  ],
});
for (const s of shares) console.log(s.id, `${s.numerator}/${s.denominator}`, amountOf(s, 60_000_000));
// 配偶者 1/2、長男・長女 1/6、孫 A・孫 B 1/12
