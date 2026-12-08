import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createNotificationService } from '../src/notifications.js';

const staff = { sub: 's1', role: 'librarian' };
const input = { member_id: 'm1', channel: 'sms', message: 'Hello' };
function setup({ fail = false, due_date = '2099-01-01' } = {}) {
  const jobs = [];
  const service = createNotificationService({
    directory: { member: async () => ({ phone: '254700000000' }), loan: async () => ({ member_id: 'm1', due_date, returned: false }) },
    sender: { send: async () => { if (fail) throw new Error('down'); } },
    schedule: (job) => jobs.push(job),
  });
  const run = async () => { while (jobs.length) await jobs.shift()(); };
  return { service, run };
}

test('queues, then sends; repeated key does not duplicate', async () => {
  const { service, run } = setup();
  const [a, b] = await Promise.all([1, 2].map(() => service.create(staff, 'key-0001', 'general', input)));
  assert.equal(a.status, 'queued');
  assert.equal(a.notification_id, b.notification_id);
  await run();
  assert.equal(service.get(staff, a.notification_id).status, 'sent');
  await assert.rejects(service.create(staff, 'key-0001', 'general', { ...input, message: 'Other' }), { status: 409 });
});

test('retries stop after three attempts', async () => {
  const { service, run } = setup({ fail: true });
  const n = await service.create(staff, 'key-0001', 'general', input);
  await run();
  for (let i = 0; i < 2; i++) { service.retry(n.notification_id); await run(); }
  assert.throws(() => service.retry(n.notification_id), { status: 409 });
});

test('loan eligibility follows the due date', async () => {
  const { service } = setup({ due_date: '2000-01-01' });
  const loan = { loan_id: 'l1', channel: 'sms' };
  await assert.rejects(service.create(staff, 'key-0001', 'loan_reminder', loan), { status: 409 });
  assert.equal((await service.create(staff, 'key-0002', 'overdue_alert', loan)).type, 'overdue_alert');
});

test('members only see their own', async () => {
  const { service } = setup();
  const n = await service.create(staff, 'key-0001', 'general', input);
  const other = { sub: 'm2', role: 'member' };
  assert.equal(service.list(other, { page: 1, page_size: 20 }).meta.total_items, 0);
  assert.throws(() => service.get(other, n.notification_id), { status: 403 });
});
