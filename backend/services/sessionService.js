/**
 * [Software Architecture: High Cohesion & Low Coupling]
 * Single-responsibility cryptographic session service. Encapsulates HMAC-SHA256 token
 * signing, validation, and revocation without coupling to Express routes or MongoDB models.
 *
 * [Virtual Identity]
 * Issues and verifies tamper-evident session tokens bound to a player's userId.
 */
const crypto = require('crypto');

const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'nebula-match-local-session-key';
const revokedTokens = new Map();

function sign(value) {
  return crypto.createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');
}

function createSession(userId) {
  const payload = Buffer.from(JSON.stringify({
    userId: String(userId),
    expiresAt: Date.now() + SESSION_DURATION_MS
  })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function getSession(token) {
  if (!token || revokedTokens.has(token)) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expectedSignature = sign(payload);
  if (signature.length !== expectedSignature.length) return null;
  const signatureMatches = crypto.timingSafeEqual(
    Buffer.from(signature),
    Buffer.from(expectedSignature)
  );
  if (!signatureMatches) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!session.userId || session.expiresAt <= Date.now()) {
      return null;
    }
    return session;
  } catch (error) {
    return null;
  }
}

function destroySession(token) {
  const session = getSession(token);
  if (session) revokedTokens.set(token, session.expiresAt);
}

module.exports = {
  SESSION_DURATION_MS,
  createSession,
  getSession,
  destroySession
};
