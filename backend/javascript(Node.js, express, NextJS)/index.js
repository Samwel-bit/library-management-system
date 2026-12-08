import { createApp } from './app.js';

if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required');
const port = process.env.PORT ?? 4000;
createApp().listen(port, () => console.log(`Notifications API on http://localhost:${port}/v1`));
