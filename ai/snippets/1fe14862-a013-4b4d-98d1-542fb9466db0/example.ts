import { reviewTerraformPlan } from './terraformPlanGate';

console.log(reviewTerraformPlan({
  format_version: '1.2', planned_values: {}, resource_changes: [
    { mode: 'managed', address: 'aws_s3_bucket.legacy', change: { actions: ['delete'] } },
  ],
}));
