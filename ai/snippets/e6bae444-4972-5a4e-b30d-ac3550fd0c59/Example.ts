import {pushDialogEscapeLayer} from './dialogEscapeStack';export function example(close:()=>void){const remove=pushDialogEscapeLayer(close);return remove;} // 破棄時にremove()を呼ぶ。
