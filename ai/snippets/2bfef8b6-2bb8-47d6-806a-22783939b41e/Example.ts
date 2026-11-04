import {setCookie,getCookie,deleteCookie} from './cookie'; export function example(){setCookie('theme','dark',30);const value=getCookie('theme');deleteCookie('theme');return value;}
