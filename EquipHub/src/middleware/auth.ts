import type { NextFunction, Request, Response } from 'express';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { profiles } from '../db/schema.ts';
import { verifySessionToken } from '../lib/auth-crypto.ts';
import { verifyFirebaseIdToken } from '../lib/firebase-admin.ts';
import { resolvePersistentSession } from '../lib/persistent-session.ts';

export const INITIAL_ADMIN_EMAIL = (process.env.INITIAL_ADMIN_EMAIL || 'kokiladilshan.00@gmail.com').trim().toLowerCase();

export interface SafeProfile {
  id: string;
  firebaseUid: string | null;
  fullName: string;
  email: string;
  registrationNo: string;
  department: string;
  phone: string;
  role: 'student' | 'lecturer' | 'admin';
  accountStatus: 'active' | 'inactive';
  createdAt: Date;
}

export interface AuthRequest extends Request {
  profile?: SafeProfile;
}

export function sanitizeProfile(row: typeof profiles.$inferSelect): SafeProfile {
  return {
    id: row.id,
    firebaseUid: row.firebaseUid,
    fullName: row.fullName,
    email: row.email,
    registrationNo: row.registrationNo,
    department: row.department,
    phone: row.phone,
    role: row.role as SafeProfile['role'],
    accountStatus: row.accountStatus as SafeProfile['accountStatus'],
    createdAt: row.createdAt,
  };
}

export async function syncFirebaseProfile(params: {
  uid: string;
  email: string;
  name?: string;
}): Promise<SafeProfile> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const isInitialAdmin = normalizedEmail === INITIAL_ADMIN_EMAIL;

  const byUid = await db
    .select()
    .from(profiles)
    .where(eq(profiles.firebaseUid, params.uid))
    .limit(1);

  if (byUid[0]) {
    return sanitizeProfile(byUid[0]);
  }

  const byEmail = await db
    .select()
    .from(profiles)
    .where(eq(profiles.email, normalizedEmail))
    .limit(1);

  if (byEmail[0]) {
    if (byEmail[0].firebaseUid === params.uid) return sanitizeProfile(byEmail[0]);
    if (byEmail[0].firebaseUid) throw new Error('Account already linked.');
    if (byEmail[0].role === 'admin' && !isInitialAdmin) throw new Error('Use the local administrator sign-in method.');
    const [linked] = await db
      .update(profiles)
      .set({
        firebaseUid: params.uid,
        role: byEmail[0].role,
      })
      .where(and(eq(profiles.id, byEmail[0].id), isNull(profiles.firebaseUid)))
      .returning();
    if (!linked) throw new Error('Account linking changed. Please sign in again.');
    return sanitizeProfile(linked);
  }

  const displayName = (params.name && params.name.trim()) || normalizedEmail.split('@')[0] || 'University Member';
  const [created] = await db
    .insert(profiles)
    .values({
      firebaseUid: params.uid,
      fullName: displayName,
      email: normalizedEmail,
      registrationNo: isInitialAdmin ? 'ADM/LAB/001' : 'PENDING',
      department: isInitialAdmin ? 'Laboratory Operations & Computing' : 'General Engineering',
      phone: '',
      role: isInitialAdmin ? 'admin' : 'student',
      accountStatus: 'active',
    })
    .returning();

  return sanitizeProfile(created);
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : null;
  try {
    if (!token) {
      const profileId = await resolvePersistentSession(req, res);
      if (!profileId) { res.status(401).json({ error: 'Please sign in to continue.' }); return; }
      const [row] = await db.select().from(profiles).where(eq(profiles.id, profileId)).limit(1);
      if (!row || row.accountStatus !== 'active') { res.status(403).json({ error: 'Account unavailable.' }); return; }
      req.profile = sanitizeProfile(row);
      next();
      return;
    }
    if (token.startsWith('ehs.')) {
      const payload = verifySessionToken(token);
      if (!payload) {
        res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
        return;
      }
      const [row] = await db
        .select()
        .from(profiles)
        .where(eq(profiles.id, payload.sub))
        .limit(1);
      if (!row) {
        res.status(401).json({ error: 'Unauthorized: Account not found' });
        return;
      }
      if (row.accountStatus !== 'active') {
        res.status(403).json({ error: 'Account deactivated. Contact the lab administrator.' });
        return;
      }
      req.profile = sanitizeProfile(row);
      next();
      return;
    }

    const decoded = await verifyFirebaseIdToken(token);
    const email = decoded.email;
    if (!email || decoded.email_verified !== true) {
      res.status(401).json({ error: 'Unauthorized: Verified account email is required' });
      return;
    }
    const profile = await syncFirebaseProfile({
      uid: decoded.uid,
      email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    });
    if (profile.accountStatus !== 'active') {
      res.status(403).json({ error: 'Account deactivated. Contact the lab administrator.' });
      return;
    }
    req.profile = profile;
    next();
  } catch (error) {
    console.error('Authentication check failed:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid authentication token' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.profile) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  if (req.profile.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator privileges required' });
    return;
  }
  next();
};
