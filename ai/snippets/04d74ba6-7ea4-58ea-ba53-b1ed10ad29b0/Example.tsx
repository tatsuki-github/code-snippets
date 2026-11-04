import React, { useState } from 'react'; import { Select as C } from './Select';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><C label="都道府県" defaultValue="tokyo" options={[{label:'東京都',value:'tokyo'},{label:'大阪府',value:'osaka'}]}/></div>}
