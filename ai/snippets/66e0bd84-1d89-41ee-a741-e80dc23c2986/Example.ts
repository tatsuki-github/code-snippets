import type {Express} from 'express';
import {createMultipartTotalSizeGuard} from './multipartContentLengthGuard';
export function mount(app:Express){app.use('/upload',createMultipartTotalSizeGuard(100*1024*1024));}
