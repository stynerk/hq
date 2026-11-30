import test from 'node:test';
import assert from 'node:assert/strict';
import {deliverBusinessReport} from './business-report.mjs';

const report = {
  content: '쟁점과 선택지\n\n<@1> A/B 중 선택해 주세요.',
  ownerId: '1',
  finalTurnId: '18446744073709551615',
  ready: () => true,
};

for (const acceptedBeforeFailure of [false, true]) {
  test(acceptedBeforeFailure ? 'retries a lost Discord response without a second HJ notification' : 'retries a rejected Discord send in the same round', async () => {
    const attempts = [];
    const notifications = new Map();
    const post = async ({body}) => {
      attempts.push(body);
      if (attempts.length === 1 && !acceptedBeforeFailure) throw new Error('connection failed before send');
      assert.equal(body.enforce_nonce, true);
      if (!notifications.has(body.nonce)) notifications.set(body.nonce, body);
      if (attempts.length === 1) throw new Error('connection failed after send');
    };
    const signal = new AbortController().signal;
    assert.equal(await deliverBusinessReport({...report, signal, post}), true);
    assert.equal(attempts.length, 2);
    assert.deepEqual(attempts[0], attempts[1]);
    assert.equal(attempts[0].nonce.length, 25);
    assert.deepEqual(attempts[0].allowed_mentions, {parse: [], users: ['1'], replied_user: false});
    assert.equal(notifications.size, 1);

    assert.equal(await deliverBusinessReport({...report, signal, finalTurnId: '100', post}), true);
    assert.equal(notifications.size, 2);
  });
}

test('a round reset aborts a pending Discord request and stops retries', async () => {
  const controller = new AbortController();
  let attempts = 0;
  const delivered = await deliverBusinessReport({...report, signal: controller.signal, post: ({signal}) => {
    attempts++;
    controller.abort();
    assert.equal(signal.aborted, true);
    return new Promise(() => {});
  }});
  assert.equal(delivered, false);
  assert.equal(attempts, 1);
});

test('a permanent Discord response ends delivery without delay or repeated authorization failures', async () => {
  let attempts = 0;
  const signal = new AbortController().signal;
  const delivered = await deliverBusinessReport({...report, signal, post: async () => {
    attempts++;
    throw Object.assign(new Error('Missing Permission'), {status: 403});
  }});
  assert.equal(delivered, false);
  assert.equal(attempts, 1);
});
