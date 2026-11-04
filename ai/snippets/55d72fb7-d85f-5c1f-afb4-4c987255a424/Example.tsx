import React, { useState } from 'react'; import { Alert as C } from './Alert';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><div className="space-y-3"><C variant="success" title="保存しました">変更を保存しました。</C><C variant="error" title="入力エラー">入力内容を確認してください。</C></div></div>}
