import React, { useState } from 'react'; import { Input as C } from './Input';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><div className="space-y-4"><C label="名前" placeholder="名前を入力"/><C label="メール" type="email" error="有効なメールを入力してください"/></div></div>}
