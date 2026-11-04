import React, { useState } from 'react'; import { AppTooltipProvider as C } from './AppTooltipProvider';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><><C/><button className="rounded bg-slate-100 p-4" data-title="ツールチップの内容です">マウスを乗せる</button></></div>}
