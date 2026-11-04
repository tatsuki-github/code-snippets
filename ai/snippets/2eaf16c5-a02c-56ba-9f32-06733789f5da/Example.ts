import {calculateTotalWithTax} from './taxUtils'; export const total=calculateTotalWithTax(1000,10); // 1100。端数丸めは利用側で行う。
