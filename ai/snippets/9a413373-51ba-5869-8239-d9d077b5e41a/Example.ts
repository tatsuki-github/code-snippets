import {acquireDialogBodyScrollLock} from './dialogBodyScrollLock'; export function example(){const release=acquireDialogBodyScrollLock();return release;} // モーダルのクローズ・アンマウント時にrelease()。
