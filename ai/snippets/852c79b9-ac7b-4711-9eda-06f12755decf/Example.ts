import {stripCosmosSystemProperties} from './cosmosSystemProperties';
export const cleaned=stripCosmosSystemProperties({id:'1',name:'a',_etag:'"1"',nested:{_ts:1,ok:true}});
