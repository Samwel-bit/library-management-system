import express from 'express';
import { authenticate, requireRole } from './auth.js';
import { ApiError } from './errors.js';
import { createNotificationService } from './notifications.js';
import { directory, sender } from './stubs.js';
import { bad, matches, onlyFields, UUID } from './validate.js';

const CHANNEL = /^(email|sms)$/;
const text = (value, max, name) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw bad(`Invalid ${name}`);
};
const integer = (value, fallback, max, name) => {
  if (value === undefined) return fallback;
  const n = Number(matches(value, /^[1-9]\d*$/, name));
  if (n > max) throw bad(`Invalid ${name}`);
  return n;
};

export function createApp() {
  const app = express();
  const router = express.Router();
  const service = createNotificationService({ directory, sender });
  const senders = [authenticate, requireRole('librarian', 'admin', 'service')];
  app.use(express.json({ limit: '20kb' }));

  const create = (path, type, idField, extra = []) => {
    router.post(path, ...senders, async (req, res) => {
      const key = matches(req.get('Idempotency-Key'), /^.{8,64}$/, 'Idempotency-Key');
      const body = onlyFields(req.body, [idField, 'channel', ...extra]);
      matches(body[idField], UUID, idField);
      matches(body.channel, CHANNEL, 'channel');
      if (type === 'general') {
        text(body.message, 1000, 'message');
        if (body.subject !== undefined) text(body.subject, 120, 'subject');
      }
      res.status(202).json(await service.create(req.user, key, type, body));
    });
  };
  create('/', 'general', 'member_id', ['subject', 'message']);
  create('/loan-reminders', 'loan_reminder', 'loan_id');
  create('/overdue-alerts', 'overdue_alert', 'loan_id');
  create('/reservation-updates', 'reservation_update', 'reservation_id');

  router.get('/', authenticate, requireRole('member', 'librarian', 'admin'), (req, res) => {
    const { page, page_size, member_id, status, type, channel } = req.query;
    if (member_id !== undefined) matches(member_id, UUID, 'member_id');
    if (status !== undefined) matches(status, /^(queued|sent|failed)$/, 'status');
    if (type !== undefined) matches(type, /^(general|loan_reminder|overdue_alert|reservation_update)$/, 'type');
    if (channel !== undefined) matches(channel, CHANNEL, 'channel');
    res.json(service.list(req.user, {
      page: integer(page, 1, Number.MAX_SAFE_INTEGER, 'page'),
      page_size: integer(page_size, 20, 100, 'page_size'),
      member_id, status, type, channel,
    }));
  });

  router.get('/:notification_id', authenticate, requireRole('member', 'librarian', 'admin'), (req, res) => {
    res.json(service.get(req.user, matches(req.params.notification_id, UUID, 'notification_id')));
  });

  router.post('/:notification_id/retry', authenticate, requireRole('librarian', 'admin'), (req, res) => {
    res.status(202).json(service.retry(matches(req.params.notification_id, UUID, 'notification_id')));
  });

  app.use('/v1/notifications', router);
  app.use((req, res, next) => next(new ApiError(404, 'not_found', 'Not found')));
  app.use((err, req, res, next) => {
    const status = err.status ?? 500;
    const known = err instanceof ApiError;
    if (status >= 500) console.error(err.message);
    res.status(status).json({
      error: {
        code: known ? err.code : status < 500 ? 'validation_error' : 'internal_error',
        message: known ? err.message : status < 500 ? 'Invalid request' : 'Unexpected server error',
      },
    });
  });
  return app;
}
