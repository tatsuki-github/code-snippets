import {validatePasswordComplexity,mapEntraPasswordError} from './passwordPolicy';
export const ok=validatePasswordComplexity('Abcd1234!');
export const weak=validatePasswordComplexity('password');
export const mapped=mapEntraPasswordError({suberror:'password_too_weak'},'パスワードを変更できません');
