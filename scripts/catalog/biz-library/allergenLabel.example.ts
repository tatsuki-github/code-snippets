import {
  buildAllergenReport,
  checkMenuForPerson,
  type Dish,
} from "./allergenLabel";

const curry: Dish = {
  name: "カレー",
  ingredients: [
    {
      name: "カレールウ",
      parts: [
        { name: "小麦粉", allergens: ["小麦"] },
        { name: "バター", allergens: ["乳"] },
      ],
    },
    { name: "豚肉", allergens: ["豚肉"] },
  ],
  sharedEquipmentAllergens: ["えび"],
};
console.log(buildAllergenReport(curry).label); // （一部に小麦・乳を含む）
console.log(checkMenuForPerson([curry], ["乳", "えび"])); // カレーは乳を含むので unsafe
