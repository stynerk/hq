import test from 'node:test';
import assert from 'node:assert/strict';
import {deliverBusinessReport} from './business-report.mjs';

test('a rejected HJ report is retried and sent once in the same round', async () => {
  const report = '쟁점과 선택지\n\n<@1> A/B 중 선택해 주세요.';
  const sentReports = [];
  let attempts = 0;
  const delivered = await deliverBusinessReport(async () => {
    if (++attempts === 1) throw new Error('connection failed before send');
    sentReports.push(report);
  }, () => true);

  assert.equal(delivered, true);
  assert.equal(attempts, 2);
  assert.deepEqual(sentReports, [report]);
});
