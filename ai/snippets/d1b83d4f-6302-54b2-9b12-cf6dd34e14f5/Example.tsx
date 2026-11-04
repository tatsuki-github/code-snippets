import React, { useState } from 'react'; import { Skeleton as C } from './Skeleton';
 export default function Demo(){const [text,setText]=useState('');const [page,setPage]=useState(1);const [open,setOpen]=useState(false);return <div className="space-y-4"><div className="space-y-4"><C height="2rem" width="70%"/><C height="1rem"/><C height="1rem" width="80%"/></div></div>}
