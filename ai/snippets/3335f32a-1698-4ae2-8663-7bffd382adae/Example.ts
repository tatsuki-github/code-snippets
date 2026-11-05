import {extractVariableKeys,renderTemplate,mergeVariableDefs} from './promptTemplateRender';
export const keys=extractVariableKeys('こんにちは{{名前}}さん');
export const text=renderTemplate('こんにちは{{名前}}さん',{名前:'太郎'});
export const defs=mergeVariableDefs({body:'{{名前}} {{年齢}}',variables:[{key:'名前',label:'お名前',required:true}]});
