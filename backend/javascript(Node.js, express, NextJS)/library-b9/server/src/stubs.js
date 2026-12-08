// Stand-ins for B2, B3, B4 and the email/SMS provider. Replace during integration.
const MEMBER = '5d2b7c9e-1111-4c3a-9d2e-123456789abc';
const members = new Map([[MEMBER, { email: 'jane@example.com', phone: '254700000000' }]]);
const loans = new Map([['3e6a1d20-3333-4f1a-8c11-abcdefabcdef', { member_id: MEMBER, due_date: '2099-01-10', returned: false }]]);
const reservations = new Map([['4f7b2e31-4444-4a2b-9d22-fedcbafedcba', { member_id: MEMBER, status: 'ready' }]]);

export const directory = {
  member: async (id) => members.get(id) ?? null,
  loan: async (id) => loans.get(id) ?? null,
  reservation: async (id) => reservations.get(id) ?? null,
};

export const sender = {
  async send({ channel, notification_id }) { console.log(`[mock ${channel}] ${notification_id}`); },
};
