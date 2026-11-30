import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

const RETRY_DELAYS_MS = [0, 250, 1000, 3000];

export async function deliverBusinessReport({content, ownerId, finalTurnId, ready, signal, post}) {
  // Discord deduplicates a sender's nonce for a few minutes. Abort queued and
  // in-flight requests well within that window, including the client's retries.
  const deliverySignal = AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
  if (deliverySignal.aborted) return false;
  const aborted = once(deliverySignal, 'abort').then(() => false);
  const body = {
    content,
    nonce: `hq53:${finalTurnId}`,
    enforce_nonce: true,
    allowed_mentions: {parse: [], users: [ownerId], replied_user: false},
  };
  for (const wait of RETRY_DELAYS_MS) {
    try {
      if (wait) await delay(wait, undefined, {signal: deliverySignal});
      if (deliverySignal.aborted || !ready()) return false;
      return await Promise.race([aborted, Promise.resolve(post({body, signal: deliverySignal})).then(() => true)]);
    } catch (error) {
      const status = error?.status;
      if (deliverySignal.aborted || (status >= 400 && status < 500 && status !== 408 && status !== 429)) return false;
    }
  }
  return false;
}
