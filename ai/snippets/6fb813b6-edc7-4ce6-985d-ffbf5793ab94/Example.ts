import {sanitizeReturnPath} from './sanitizeReturnPath';
export const ok=sanitizeReturnPath('/home?x=1','https://app.example.test');
export const blocked=sanitizeReturnPath('https://evil.example.test/','https://app.example.test');
export const authBlocked=sanitizeReturnPath('/signin','https://app.example.test',(p)=>p==='/signin');
