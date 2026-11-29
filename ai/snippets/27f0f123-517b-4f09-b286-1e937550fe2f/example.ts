import {
  convertVolume,
  mlToSpoon,
  scaleRecipe,
  volumeToGrams,
} from "./recipeScale";

const curry = [
  { name: "鶏もも肉", amount: 300, unit: "g" },
  { name: "玉ねぎ", amount: 1, unit: "個" },
  { name: "水", amount: 400, unit: "ml" },
  { name: "塩", amount: 1, unit: "小さじ", seasoning: true },
  { name: "胡椒", amount: null, unit: "少々" },
];
// 2 人分 → 5 人分（調味料は 0.8 乗でゆるやかに）
for (const i of scaleRecipe(curry, 2, 5, { seasoningExponent: 0.8 }))
  console.log(i.display);
console.log(
  mlToSpoon(45).display,
  convertVolume(2, "大さじ", "ml"),
  volumeToGrams(15, 0.92),
);
