import React, { useState } from 'react'; import C from './JSONViewer';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><C data={{name:'サンプル',items:[{id:1,active:true},{id:2,active:false}]}} onSelectPath={setText} showSearchBar/><p>選択パス: {text}</p></div>}
