import jwt from 'jsonwebtoken';
import { ApiError } from './errors.js';

export function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  try {
    if (scheme !== 'Bearer') throw new Error();
    req.user = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch {
    return next(new ApiError(401, 'unauthorized', 'Missing or invalid token'));
  }
  next();
}

export const requireRole = (...roles) => (req, res, next) =>
  next(roles.includes(req.user.role) ? undefined : new ApiError(403, 'forbidden', 'Not permitted'));
