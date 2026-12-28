import { createPublicKey, verify } from 'node:crypto';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

// Firebase publishes rotating RSA signing certificates for ID tokens. This
// avoids loading the incompatible Admin SDK in the serverless function.
const certUrl = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certificates: Record<string, string> = {};
let expiresAt = 0;
let refreshing: Promise<void> | undefined;
async function refreshCertificates() {
  refreshing ??= (async () => {
    const response = await fetch(certUrl, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok) throw new Error('Unable to retrieve Firebase signing certificates.');
    const keys = await response.json() as Record<string, string>;
    certificates = keys;
    const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get('cache-control') ?? '')?.[1] ?? 300);
    expiresAt = Date.now() + Math.max(30, Math.min(maxAge, 86400)) * 1000;
  })().finally(() => { refreshing = undefined; });
  return refreshing;
}

export async function verifyFirebaseIdToken(token: string) {
  const parts = token.split('.');
  if (parts.length !== 3 || token.length > 12000) throw new Error('Invalid Firebase ID token.');
  const [headerPart, payloadPart, signature] = parts;
  const header = JSON.parse(Buffer.from(headerPart,'base64url').toString('utf8'));
  const claims = JSON.parse(Buffer.from(payloadPart,'base64url').toString('utf8'));
  const now = Math.floor(Date.now()/1000);
  const project = firebaseConfig.projectId;
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid ||
    claims.aud !== project || claims.iss !== 'https://securetoken.google.com/' + project ||
    typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128 ||
    !Number.isFinite(claims.exp) || claims.exp <= now ||
    !Number.isFinite(claims.iat) || claims.iat > now + 30 ||
    !Number.isFinite(claims.auth_time) || claims.auth_time > now + 30) {
    throw new Error('Invalid Firebase ID token claims.');
  }
  if (Date.now() >= expiresAt) await refreshCertificates();
  // Avoid attacker-triggered refresh storms; Google publishes overlapping keys.
  if (!Object.hasOwn(certificates, header.kid)) throw new Error('Unknown Firebase signing certificate.');
  const pem = certificates[header.kid];
  if (typeof pem !== 'string' || !verify('RSA-SHA256',Buffer.from(headerPart+'.'+payloadPart),createPublicKey(pem),Buffer.from(signature,'base64url'))) throw new Error('Invalid Firebase signature.');
  return { uid: claims.sub as string, email: typeof claims.email === 'string' ? claims.email : undefined, email_verified: claims.email_verified === true, name: typeof claims.name === 'string' ? claims.name : undefined };
}
