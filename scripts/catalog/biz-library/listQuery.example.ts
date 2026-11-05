import { escapeLike, parseFilters, parseSort } from './listQuery';

const sort = parseSort('-createdAt,name', ['createdAt', 'name', 'status'], [{ field: 'createdAt', direction: 'desc' }]);
// 許可リスト済みの列名だけを ORDER BY に連結する（値はプレースホルダー）
const orderBy = sort.map((s) => `"${s.field}" ${s.direction === 'desc' ? 'DESC' : 'ASC'}`).join(', ');
console.log(orderBy);

const { value, errors } = parseFilters({ status: 'active', minAmount: '1000', from: '2026-01-01' }, { status: { enum: ['active', 'closed'] }, minAmount: 'number', from: 'date' });
console.log(value, errors, escapeLike('50%_off'));
