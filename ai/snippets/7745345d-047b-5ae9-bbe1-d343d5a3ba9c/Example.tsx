import React, { useState } from 'react'; import { SearchInput as C } from './SearchInput';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><><C value={text} onValueChange={setText} placeholder="キーワードを入力"/><p>検索: {text}</p></></div>}
