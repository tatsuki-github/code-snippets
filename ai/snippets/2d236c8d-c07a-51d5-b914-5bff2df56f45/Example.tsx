import React, { useState } from 'react'; import { Badge as C } from './Badge';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><><C variant="green" dot>公開中</C> <C variant="yellow">レビュー待ち</C> <C variant="red">エラー</C></></div>}
