import {setTimeout as delay} from 'node:timers/promises';

const REPORT_RETRY_DELAY_MS = 250;
const REPORT_RETRIES = 2;

export async function deliverBusinessReport(send, ready) {
  for (let attempt = 0; attempt <= REPORT_RETRIES && ready(); attempt++) {
    try {
      await send();
      return true;
    } catch {
      if (attempt < REPORT_RETRIES && ready()) await delay(REPORT_RETRY_DELAY_MS);
    }
  }
  return false;
}
