import {decodeMultipartFilename} from './decodeMultipartFilename'; export const example = decodeMultipartFilename(Buffer.from('日本語.csv','utf8').toString('latin1'));
