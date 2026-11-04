import {mapWithConcurrency} from './concurrency'; export async function example(){return mapWithConcurrency([1,2,3],2,async value=>value*2);}
