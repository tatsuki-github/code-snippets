// index.ts（デプロイ例: gcloud functions deploy createUser --gen2 --runtime=nodejs22 --trigger-http --entry-point=createUser
//   --service-account=fn-runtime@PROJECT.iam.gserviceaccount.com --no-allow-unauthenticated）
// Pub/Sub:  --trigger-topic=orders --entry-point=onOrderPublished --retry
// Storage:  --trigger-event-filters="type=google.cloud.storage.object.v1.finalized" --trigger-event-filters="bucket=my-uploads" --entry-point=onUpload
import {
  HttpError, jsonHttpHandler, pubSubEventHandler, registerFunctions, storageFinalizedHandler,
} from './gcpCloudFunctionsHandlers';

type CreateUser = { email: string; name?: string };

registerFunctions({
  http: {
    createUser: jsonHttpHandler<CreateUser, { id: string }>({
      parse: (b) => {
        const v = b as Partial<CreateUser> | undefined;
        if (typeof v?.email !== 'string' || !/^[^@\s]+@[^@\s]+$/.test(v.email)) throw new HttpError(400, 'invalid_argument', 'email が不正です');
        return { email: v.email, name: typeof v.name === 'string' ? v.name.slice(0, 100) : undefined };
      },
      handle: async (input) => ({ id: `u-${Buffer.from(input.email).toString('hex').slice(0, 12)}` }),
      successStatus: 201,
    }),
  },
  cloudEvent: {
    onOrderPublished: pubSubEventHandler(async (message) => {
      const order = JSON.parse(message.data.toString('utf8')) as { orderId: string };
      console.log(JSON.stringify({ severity: 'INFO', message: '注文を受信', orderId: order.orderId, messageId: message.messageId }));
    }, { maxEventAgeMs: 30 * 60 * 1000 }),
    onUpload: storageFinalizedHandler(async (obj) => {
      console.log(JSON.stringify({ severity: 'INFO', message: 'アップロードを検知', object: `gs://${obj.bucket}/${obj.name}`, size: obj.size }));
    }, { prefix: 'incoming/', maxSizeBytes: 100 * 1024 * 1024 }),
  },
});
