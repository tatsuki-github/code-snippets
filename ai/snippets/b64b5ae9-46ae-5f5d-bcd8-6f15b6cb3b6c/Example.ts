import {flowEventBus} from './eventBus'; export function example(){const unsubscribe=flowEventBus.subscribe('saved',data=>console.log(data));flowEventBus.publish('saved',{id:'1'});unsubscribe();}
