import React, { useState } from 'react'; import { Button as C } from './Button';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><> <C variant="primary">保存する</C> <C variant="secondary">キャンセル</C> <C variant="danger">削除</C> <C loading>処理中</C></></div>}
