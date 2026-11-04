import {createRetryableImport} from './lazyWithRetry'; export function example<T>(loader:()=>Promise<T>){return createRetryableImport(loader);} // 実際の画面のimport関数をloaderに渡す。
