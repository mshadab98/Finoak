/**
 * Rate limits (1 मिनट की खिड़की)। Login के बाद limit हर user पर अलग लगती है
 * (UserThrottlerGuard), login से पहले IP पर।
 */
const MINUTE = 60_000;

/** Admin: पढ़ना — 60 requests/मिनट प्रति admin। */
export const ADMIN_READ_LIMIT = { default: { limit: 60, ttl: MINUTE } };

/** Admin: बदलाव (approve, freeze, reverse...) — 20/मिनट। */
export const ADMIN_WRITE_LIMIT = { default: { limit: 20, ttl: MINUTE } };

/** Admin: सबसे संवेदनशील (block, roles, close, merchant बनाना) — 10/मिनट। */
export const ADMIN_SENSITIVE_LIMIT = { default: { limit: 10, ttl: MINUTE } };
