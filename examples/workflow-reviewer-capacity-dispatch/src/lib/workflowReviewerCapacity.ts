type Review = { id: string; requester: string; role: string; due: number };
type Reviewer = { id: string; roles: string[]; capacity: number; assigned: number; online: boolean };
const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

export function dispatchWorkflowReviews(reviews: readonly Review[], reviewers: readonly Reviewer[]) {
  if (new Set(reviews.map(({ id }) => id)).size !== reviews.length ||
      new Set(reviewers.map(({ id }) => id)).size !== reviewers.length ||
      reviews.some((row) => !row.id || !row.requester || !row.role || !Number.isSafeInteger(row.due)) ||
      reviewers.some((row) => !row.id || typeof row.online !== 'boolean' || !Array.isArray(row.roles) ||
        !Number.isSafeInteger(row.capacity) || !Number.isSafeInteger(row.assigned) || row.assigned < 0 || row.capacity < row.assigned)) {
    throw new TypeError('Invalid review dispatch inventory');
  }
  const pool = reviewers.map((row) => ({ ...row }));
  return [...reviews].sort((a, b) => a.due - b.due || compare(a.id, b.id)).map((review) => {
    const candidate = pool.filter((row) => row.online && row.id !== review.requester &&
      row.roles.includes(review.role) && row.assigned < row.capacity)
      .sort((a, b) => a.assigned - b.assigned || compare(a.id, b.id))[0];
    if (candidate) candidate.assigned++;
    return { id: review.id, reviewer: candidate?.id ?? null };
  });
}
