import { dispatchWorkflowReviews } from './workflowReviewerCapacity';

export function run(s: { reviews: Parameters<typeof dispatchWorkflowReviews>[0]; reviewers: Parameters<typeof dispatchWorkflowReviews>[1] }) {
  return dispatchWorkflowReviews(s.reviews, s.reviewers);
}
