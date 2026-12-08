import { randomUUID } from 'node:crypto';
import { ApiError } from './errors.js';
import { bad } from './validate.js';

const notFound = (what) => new ApiError(404, 'not_found', `${what} not found`);
const conflict = (message) => new ApiError(409, 'conflict', message);

// In-memory storage and queue for the draft. Replace with a database and a job queue.
export function createNotificationService({ directory, sender, schedule = setImmediate }) {
  const items = new Map();
  const keys = new Map();
  const isStaff = (user) => ['librarian', 'admin'].includes(user.role);

  async function deliver(n) {
    n.attempts += 1;
    try {
      const member = await directory.member(n.member_id);
      const to = n.channel === 'email' ? member?.email : member?.phone;
      if (!to) throw new Error('no contact');
      await sender.send({ ...n, to });
      Object.assign(n, { status: 'sent', sent_at: new Date().toISOString(), failure_reason: null });
    } catch {
      Object.assign(n, { status: 'failed', failure_reason: 'Delivery failed' });
    }
  }

  async function compose(type, input) {
    if (type === 'general') {
      if (input.channel === 'email' && !input.subject) throw bad('subject is required for email');
      if (input.channel === 'sms' && input.subject) throw bad('subject is not allowed for sms');
      if (input.channel === 'sms' && input.message.length > 160) throw bad('sms message is limited to 160 characters');
      return { member_id: input.member_id, subject: input.subject ?? null, message: input.message };
    }
    const email = (subject) => (input.channel === 'email' ? subject : null);
    if (type === 'reservation_update') {
      const r = await directory.reservation(input.reservation_id);
      if (!r) throw notFound('Reservation');
      return { member_id: r.member_id, subject: email('Reservation update'), message: `Your reservation status is now: ${r.status}.` };
    }
    const loan = await directory.loan(input.loan_id);
    if (!loan) throw notFound('Loan');
    // A loan is overdue once its due date has passed in East Africa Time.
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const overdue = loan.due_date < today;
    if (loan.returned || overdue !== (type === 'overdue_alert')) throw conflict('Loan is not eligible for this notification');
    return {
      member_id: loan.member_id,
      subject: email(overdue ? 'Overdue loan' : 'Loan reminder'),
      message: overdue
        ? `Your library loan was due on ${loan.due_date}. Please return it.`
        : `Reminder: your library loan is due on ${loan.due_date}.`,
    };
  }

  async function build(type, input) {
    const content = await compose(type, input);
    if (!(await directory.member(content.member_id))) throw notFound('Member');
    const n = {
      notification_id: randomUUID(), type, channel: input.channel, ...content, status: 'queued', attempts: 0,
      loan_id: input.loan_id ?? null, reservation_id: input.reservation_id ?? null,
      failure_reason: null, created_at: new Date().toISOString(), sent_at: null,
    };
    items.set(n.notification_id, n);
    schedule(() => deliver(n));
    return n;
  }

  function find(id) {
    const n = items.get(id);
    if (!n) throw notFound('Notification');
    return n;
  }

  return {
    async create(user, key, type, input) {
      const scoped = `${user.sub}:${key}`;
      const fingerprint = JSON.stringify([type, Object.entries(input).sort()]);
      let entry = keys.get(scoped);
      if (entry && entry.fingerprint !== fingerprint) throw conflict('Idempotency-Key was used for a different request');
      if (!entry) {
        // Store the promise before awaiting so concurrent repeats share one notification.
        entry = { fingerprint, result: build(type, input) };
        keys.set(scoped, entry);
        entry.result.catch(() => keys.delete(scoped));
      }
      return { ...(await entry.result) };
    },
    list(user, { page, page_size, ...filters }) {
      if (!isStaff(user)) {
        if (filters.member_id && filters.member_id !== user.sub) throw new ApiError(403, 'forbidden', 'Not permitted');
        filters.member_id = user.sub;
      }
      const all = [...items.values()].reverse()
        .filter((n) => Object.entries(filters).every(([k, v]) => !v || n[k] === v));
      return {
        data: all.slice((page - 1) * page_size, page * page_size),
        meta: { page, page_size, total_items: all.length, total_pages: Math.ceil(all.length / page_size) },
      };
    },
    get(user, id) {
      const n = find(id);
      if (!isStaff(user) && n.member_id !== user.sub) throw new ApiError(403, 'forbidden', 'Not permitted');
      return n;
    },
    retry(id) {
      const n = find(id);
      if (n.status !== 'failed' || n.attempts >= 3) throw conflict('Notification cannot be retried');
      n.status = 'queued';
      n.failure_reason = null;
      schedule(() => deliver(n));
      return { ...n };
    },
  };
}
