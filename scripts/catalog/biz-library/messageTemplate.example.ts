import {
  missingVariables,
  pickPlural,
  render,
  translate,
  type Catalog,
} from "./messageTemplate";

const catalog: Catalog = {
  ja: {
    welcome: "{{user.name|お客様}}、ようこそ。注文番号は {{order.id}} です。",
    items_other: "{{count}} 件の商品",
  },
  en: {
    welcome: "Welcome, {{user.name|guest}}. Your order is {{order.id}}.",
    items_one: "1 item",
    items_other: "{{count}} items",
  },
};
console.log(translate(catalog, "welcome", { order: { id: "A-100" } }, "ja-JP")); // お客様、ようこそ。…
console.log(
  translate(
    catalog,
    "welcome",
    { user: { name: "Taro" }, order: { id: "A-100" } },
    "fr",
  ),
); // 既定の英語へ
console.log(
  render("<p>{{name}}</p>", { name: "<script>x</script>" }, { html: true }),
); // エスケープされる
console.log(missingVariables("{{a}} {{b|x}} {{c.d}}", { a: 1 })); // [ 'c.d' ]
const p = pickPlural(catalog, "items", 1, "en");
console.log(render(p.template, { count: 1 }));
