import { ageOn, classAge, fiscalYearOf, legalAgeOn, nurseryClassLabel, schoolGrade } from './schoolYear';

console.log(fiscalYearOf('2027-03-31'), fiscalYearOf('2027-04-01')); // 2026 2027
// 4/1 生まれは法律上 3/31 に年をとるので、4/2 生まれより 1 つ上の学年(早生まれ)
console.log(classAge('2022-04-01', 2026), classAge('2022-04-02', 2026)); // 4 3
console.log(nurseryClassLabel(classAge('2024-10-15', 2026))); // 1歳児
console.log(schoolGrade('2020-04-01', 2026)?.label, schoolGrade('2020-04-02', 2026)); // 小学1年 null(まだ年長)
// 普段の満年齢(誕生日当日)と法律上の年齢(前日)の違い
console.log(ageOn('2020-11-10', '2026-11-09'), legalAgeOn('2020-11-10', '2026-11-09')); // 5 6
