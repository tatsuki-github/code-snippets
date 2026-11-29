import { summarizeByTerm, type CourseResult } from "./gpaCalc";

const courses: CourseResult[] = [
  { name: "線形代数", term: "2025-前期", credits: 2, score: 92 }, // 秀 4.0
  { name: "英語", term: "2025-前期", credits: 1, score: 75 }, // 良 2.0
  { name: "統計学", term: "2025-後期", credits: 2, score: 55 }, // 不可（単位は取れない・GPA の分母には入る）
];
const r = summarizeByTerm(courses);
console.log(r.terms["2025-前期"]); // gpa 3.33
console.log(r.total); // gpa 2・取得 3 単位
