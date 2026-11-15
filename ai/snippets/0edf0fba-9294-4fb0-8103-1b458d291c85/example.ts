import { parquetFileMetadata, parquetFileRows, parquetRows, readParquet } from './parquet';
import { readFile } from 'node:fs/promises';

// 大きなファイルは、フッターで中身を確かめてから、必要な列だけを 1 行ずつ読む（ファイル全体はメモリに載せない）
const meta = await parquetFileMetadata('sales.parquet');
console.log(meta.numRows, meta.columns); // [{ name: 'id', physicalType: 'INT64', logicalType: null, optional: false, readable: true }, …]

let total = 0;
for await (const row of parquetFileRows('sales.parquet', { columns: ['region', 'amount'] })) total += Number(row.amount);
console.log(total);

// バイト列からも読める（HTTP で受け取った Parquet など）
const bytes = new Uint8Array(await readFile('small.parquet'));
const { rows } = readParquet(bytes);
console.log(rows[0]); // { id: 1, name: '田中', born: '1990-05-17'（DATE は文字列）, created: Date（タイムスタンプ）, price: '12.50'（DECIMAL は文字列で正確に） }
for (const row of parquetRows(bytes, { maxRows: 10 })) console.log(row);
