import React, { useState } from 'react'; import { Card as C } from './Card';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><C variant="border"><C.Header category="EXAMPLE" title="サンプルカード" subtitle="カードの説明"/><C.Body>カードの本文です。</C.Body><C.Footer>フッター</C.Footer></C></div>}
