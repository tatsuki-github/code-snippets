import React, { useState } from 'react'; import { Pagination as C } from './Pagination';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><><C page={page} totalPages={10} onPageChange={setPage}/><p>現在のページ: {page}</p></></div>}
