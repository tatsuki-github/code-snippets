import {escapeODataString,oDataEquals,buildFindUserByEmailFilter} from './odataEscape';
export const escaped=escapeODataString("O'Brien");
export const filter=oDataEquals('displayName',"O'Brien");
export const findUser=buildFindUserByEmailFilter('alice@example.test');
