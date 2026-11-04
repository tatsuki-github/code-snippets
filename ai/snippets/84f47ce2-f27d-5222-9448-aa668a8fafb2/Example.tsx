import React, { useState } from 'react'; import { Collapsible as C } from './Collapsible';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><C trigger="クリックして詳細を表示"><p className="p-4">折りたたまれていた内容です。</p></C></div>}
