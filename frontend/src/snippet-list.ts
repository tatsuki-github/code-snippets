import { rankSnippets } from '../../shared/search';
import type { Snippet } from '../../shared/snippet';

export function snippetList<T extends Snippet>(items:T[],query:string,filters:{favorite:boolean;category:string;technology:string;tag:string;order:string}):T[]{
 const {favorite,category,technology,tag,order}=filters;
 // Determine partial matches within the visible library, not across excluded items.
 const candidates=items.filter(s=>(!favorite||s.favorite)&&(category==='すべて'||s.category===category)&&(technology==='すべて'||s.technologies.includes(technology))&&(!tag||s.tags.includes(tag)));
 return rankSnippets(candidates,query).map(x=>x.snippet as T).sort((a,b)=>order==='title'?a.title.localeCompare(b.title,'ja'):b.updatedAt.localeCompare(a.updatedAt));
}
