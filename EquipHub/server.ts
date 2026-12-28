import 'dotenv/config';
import crypto from 'node:crypto';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { and, count, desc, eq, gt, ilike, inArray, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { db, pool } from './src/db/index.ts';
import { ensureSchema } from './src/db/migrate.ts';
import { issuePersistentSession, removePersistentSession } from './src/lib/persistent-session.ts';
import {
  activityLogs,
  bookingApprovals,
  bookings,
  categories,
  damageReports,
  equipment,
  equipmentIssues,
  equipmentReturns,
  labSettings,
  notifications,
  passwordResets,
  profiles,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  hashPassword,
  hashResetToken,
  signSessionToken,
  verifyPassword,
} from './src/lib/auth-crypto.ts';
import {
  INITIAL_ADMIN_EMAIL,
  requireAdmin,
  requireAuth,
  sanitizeProfile,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  createBookingRequest,
  createNotification,
  decideBookingTransactional,
  getFilteredReports,
  getLabSettings,
  HttpError,
  issueEquipmentTransactional,
  recordActivity,
  returnEquipmentTransactional,
  syncOverdueNotifications,
} from './src/services/labService.ts';

const app = express();
const PORT = Number(process.env.PORT || 3000);
const UPLOAD_DIR = path.resolve(process.cwd(), 'public', 'uploads');

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!['GET','HEAD','OPTIONS'].includes(req.method) && origin && host) {
    try { if (new URL(origin).host !== host) { res.status(403).json({ error: 'Cross-origin request denied.' }); return; } }
    catch { res.status(403).json({ error: 'Invalid origin.' }); return; }
  }
  next();
});

// Existing local upload URLs remain readable on a persistent server.
if (!process.env.VERCEL && process.env.EQUIPHUB_EDGE !== 'true') app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/health', async (_req, res) => {
  try {
    await ensureSchema();
    await pool.query('SELECT 1');
    res.json({ ok: true, service: 'EquipHub' });
  } catch (error) {
    console.error('Database health check failed:', error);
    const pgCode = (error as { code?: string; cause?: { code?: string } })?.cause?.code ?? (error as { code?: string })?.code;
    const code = pgCode === 'DB_CONFIG_MISSING' || pgCode === 'DB_CONFIG_INVALID' ? pgCode
      : pgCode === '28P01' || pgCode === '28000' ? 'DB_AUTH_FAILED'
      : ['ECONNREFUSED','ETIMEDOUT','ENETUNREACH','ENOTFOUND','EHOSTUNREACH'].includes(pgCode ?? '') ? 'DB_NETWORK_FAILED'
      : pgCode?.includes('CERT') || pgCode?.includes('SSL') ? 'DB_TLS_FAILED' : 'DB_MIGRATION_OR_CONNECTION_FAILED';
    res.status(503).json({ ok: false, service: 'EquipHub', error: 'Database unavailable. Check the server configuration.', code });
  }
});

// Ensure seed data on first API request lazily (no startup pool probes)
app.use('/api', async (_req: Request, _res: Response, next: NextFunction) => {
  try {
    await ensureSchema();
    if (process.env.SEED_DEMO_DATA === 'true') await ensureSeeded();
    next();
  } catch (err) {
    let cause: unknown = err;
    for (let depth = 0; depth < 5 && cause; depth += 1) {
      if (typeof cause !== 'object') break;
      const pgError = cause as {
        message?: string;
        code?: string;
        detail?: string;
        schema?: string;
        table?: string;
        cause?: unknown;
      };
      console.error('Database seed error', {
        message: pgError.message,
        code: pgError.code,
        detail: pgError.detail,
        schema: pgError.schema,
        table: pgError.table,
      });
      cause = pgError.cause;
    }
    _res.status(503).json({ error: 'Database unavailable. Please contact the administrator.' });
  }
});

// ==================== AUTH ROUTES ====================

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const { fullName, email, password, registrationNo, department, phone, role } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
    const cleanRegNo = typeof registrationNo === 'string' ? registrationNo.trim() : '';
    const cleanDept = typeof department === 'string' ? department.trim() : '';
    const cleanPhone = typeof phone === 'string' ? phone.trim() : '';
    const cleanRole = role === 'lecturer' ? 'lecturer' : role === 'student' ? 'student' : null;

    if (!cleanName || cleanName.length < 2) {
      throw new HttpError(400, 'Full name is required.');
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new HttpError(400, 'A valid university email address is required.');
    }
    if (typeof password !== 'string' || password.length < 8) {
      throw new HttpError(400, 'Password must be at least 8 characters.');
    }
    if (!cleanRegNo) {
      throw new HttpError(400, 'University registration number is required.');
    }
    if (!cleanDept) {
      throw new HttpError(400, 'Department is required.');
    }
    if (!cleanRole) {
      throw new HttpError(400, 'Registration role must be Student or Lecturer.');
    }

    if (cleanEmail === INITIAL_ADMIN_EMAIL) {
      throw new HttpError(403, 'The administrator must sign in with the verified Google account.');
    }
    const existing = await db
      .select({ id: profiles.id })
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    if (existing[0]) {
      throw new HttpError(409, 'An account with this email already exists.');
    }

    const passwordHash = hashPassword(password);
    const [created] = await db
      .insert(profiles)
      .values({
        fullName: cleanName,
        email: cleanEmail,
        passwordHash,
        registrationNo: cleanRegNo,
        department: cleanDept,
        phone: cleanPhone,
        role: cleanRole,
        accountStatus: 'active',
      })
      .returning();

    await recordActivity(created.id, 'USER_REGISTERED', `${created.fullName} registered as ${created.role}.`);
    await issuePersistentSession(req, res, created.id);
    res.status(201).json({ profile: sanitizeProfile(created) });
  } catch (error) {
    handleError(res, error, 'Registration failed.');
  }
});

app.post('/api/auth/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body ?? {};
    const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!cleanEmail || typeof password !== 'string' || !password) {
      throw new HttpError(400, 'Email and password are required.');
    }

    if (cleanEmail.length > 254 || password.length > 1024) throw new HttpError(400, 'Invalid email or password.');
    const attemptKey = crypto.createHash('sha256').update(cleanEmail).digest('hex');
    const attempted = await pool.query(
      `INSERT INTO equiphub_login_attempts(key_hash,attempts,window_start)
       VALUES ($1,1,NOW()) ON CONFLICT (key_hash) DO UPDATE SET
       attempts=CASE WHEN equiphub_login_attempts.window_start < NOW()-INTERVAL '10 minutes' THEN 1 ELSE equiphub_login_attempts.attempts+1 END,
       window_start=CASE WHEN equiphub_login_attempts.window_start < NOW()-INTERVAL '10 minutes' THEN NOW() ELSE equiphub_login_attempts.window_start END
       RETURNING attempts`, [attemptKey]);
    if (attempted.rows[0].attempts > 20) throw new HttpError(429, 'Too many login attempts. Please try again in 10 minutes.');
    const [user] = await db
      .select()
      .from(profiles)
      .where(eq(profiles.email, cleanEmail))
      .limit(1);

    if (!user || !verifyPassword(password, user.passwordHash)) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    if (user.accountStatus !== 'active') {
      throw new HttpError(403, 'Account has been deactivated by an administrator.');
    }

    await pool.query("DELETE FROM equiphub_login_attempts WHERE key_hash=$1 OR window_start < NOW()-INTERVAL '1 day'", [attemptKey]);
    await issuePersistentSession(req, res, user.id);
    await recordActivity(user.id, 'USER_LOGIN', `${user.fullName} signed in.`);
    res.json({ profile: sanitizeProfile(user) });
  } catch (error) {
    handleError(res, error, 'Sign in failed.');
  }
});

// Email and registration numbers are not secrets. A reset code is issued
// only by an authenticated administrator after identity verification.
app.post('/api/auth/forgot-password', (_req, res) => {
  res.json({ ok: true, message: 'Contact the laboratory administrator to verify your identity and request a one-time reset code.' });
});

app.post('/api/auth/reset-password', async (req: Request, res: Response) => {
  try {
    const { token, newPassword } = req.body ?? {};
    if (typeof token !== 'string' || !token.trim()) {
      throw new HttpError(400, 'Reset token is required.');
    }
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      throw new HttpError(400, 'New password must be at least 8 characters.');
    }

    const tokenHash = hashResetToken(token.trim());
    const [resetRow] = await db
      .select()
      .from(passwordResets)
      .where(
        and(
          eq(passwordResets.tokenHash, tokenHash),
          isNull(passwordResets.usedAt),
          gt(passwordResets.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!resetRow) {
      throw new HttpError(400, 'Invalid or expired password reset token.');
    }

    const passwordHash = hashPassword(newPassword);
    await db.transaction(async (tx) => {
      const [claimed] = await tx.update(passwordResets).set({ usedAt: new Date() })
        .where(and(eq(passwordResets.id, resetRow.id), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
        .returning();
      if (!claimed) throw new HttpError(400, 'Invalid or expired password reset token.');
      await tx.update(profiles).set({ passwordHash }).where(eq(profiles.id, resetRow.profileId));
      await tx.execute(sql`DELETE FROM equiphub_sessions WHERE profile_id = ${resetRow.profileId}`);
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(and(eq(passwordResets.profileId, resetRow.profileId), isNull(passwordResets.usedAt)));
    });

    await recordActivity(resetRow.profileId, 'PASSWORD_RESET', 'Password reset completed.');
    res.json({ ok: true, message: 'Your password has been updated. You can now sign in.' });
  } catch (error) {
    handleError(res, error, 'Password reset failed.');
  }
});

// Desktop Google sign-in uses the system browser, not an embedded OAuth
// user-agent. Only the desktop process holds the random proof/verifier.
app.post('/api/auth/desktop/authorize', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const challenge = req.body?.challenge;
    if (typeof challenge !== 'string' || !/^[a-f0-9]{64}$/.test(challenge)) throw new HttpError(400, 'Invalid sign-in request.');
    await pool.query('DELETE FROM desktop_auth_codes WHERE expires_at <= NOW()');
    await pool.query("INSERT INTO desktop_auth_codes(challenge, profile_id, expires_at) VALUES ($1,$2,NOW() + interval '5 minutes') ON CONFLICT DO NOTHING", [challenge, req.profile!.id]);
    res.set('Cache-Control', 'no-store').json({ ok: true });
  } catch (error) { handleError(res, error, 'Unable to authorize desktop session.'); }
});

app.post('/api/auth/desktop/exchange', async (req: Request, res: Response) => {
  try {
    const verifier = req.body?.verifier;
    if (typeof verifier !== 'string' || !/^[a-f0-9]{64}$/.test(verifier)) throw new HttpError(400, 'Invalid sign-in request.');
    const challenge = crypto.createHash('sha256').update(verifier).digest('hex');
    const { rows } = await pool.query('DELETE FROM desktop_auth_codes WHERE challenge = $1 AND expires_at > NOW() RETURNING profile_id', [challenge]);
    res.set('Cache-Control', 'no-store');
    if (!rows[0]) { res.status(202).json({ pending: true }); return; }
    const [user] = await db.select().from(profiles).where(eq(profiles.id, rows[0].profile_id)).limit(1);
    if (!user || user.accountStatus !== 'active') throw new HttpError(403, 'Account unavailable.');
    res.json({ token: signSessionToken(user.id, user.email, 5 * 60), profile: sanitizeProfile(user) });
  } catch (error) { handleError(res, error, 'Unable to exchange desktop sign-in.'); }
});

app.post('/api/auth/remember', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await issuePersistentSession(req, res, req.profile!.id);
    res.json({ ok: true, profile: req.profile });
  } catch (error) { handleError(res, error, 'Could not remember the session.'); }
});
app.post('/api/auth/logout', async (req, res) => {
  try {
    await removePersistentSession(req, res);
    res.json({ ok: true });
  } catch (error) { handleError(res, error, 'Could not sign out.'); }
});
app.get('/api/auth/me', requireAuth, (req: AuthRequest, res: Response) => {
  res.json({ profile: req.profile });
});

app.patch('/api/auth/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const profile = req.profile!;
    const { fullName, registrationNo, department, phone, role } = req.body ?? {};
    const updates: Partial<typeof profiles.$inferInsert> = {};

    if (typeof fullName === 'string' && fullName.trim().length >= 2) {
      updates.fullName = fullName.trim();
    }
    if (typeof registrationNo === 'string' && registrationNo.trim()) {
      updates.registrationNo = registrationNo.trim();
    }
    if (typeof department === 'string' && department.trim()) {
      updates.department = department.trim();
    }
    if (typeof phone === 'string') {
      updates.phone = phone.trim();
    }
    // Allow completing onboarding role ONLY if currently student with PENDING regNo and choosing student/lecturer (never admin!)
    if (
      profile.registrationNo === 'PENDING' &&
      (role === 'student' || role === 'lecturer') &&
      profile.role !== 'admin'
    ) {
      updates.role = role;
    }

    if (Object.keys(updates).length === 0) {
      res.json({ profile });
      return;
    }
    const [updated] = await db
      .update(profiles)
      .set(updates)
      .where(eq(profiles.id, profile.id))
      .returning();

    res.json({ profile: sanitizeProfile(updated) });
  } catch (error) {
    handleError(res, error, 'Failed to update profile.');
  }
});

// ==================== DASHBOARD SUMMARY ====================

app.get('/api/dashboard/summary', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await syncOverdueNotifications();
    const profile = req.profile!;
    const settings = await getLabSettings();
    const now = new Date(Date.now() - settings.overdueGraceMinutes * 60_000);

    const [{ value: availableEquipment }] = await db
      .select({ value: count() })
      .from(equipment)
      .where(eq(equipment.availabilityStatus, 'available'));

    if (profile.role === 'admin') {
      const allEquip = await db.select({ status: equipment.availabilityStatus }).from(equipment);
      const allBookings = await db
        .select({ status: bookings.status, endDatetime: bookings.endDatetime })
        .from(bookings);

      const totalEquipment = allEquip.filter((e) => e.status !== 'archived').length;
      const issuedEquipment = allEquip.filter((e) => e.status === 'issued').length;
      const damagedEquipment = allEquip.filter(
        (e) => e.status === 'damaged' || e.status === 'maintenance',
      ).length;
      const pendingRequests = allBookings.filter((b) => b.status === 'pending').length;
      const approvedBookings = allBookings.filter((b) => b.status === 'approved').length;
      const overdueEquipment = allBookings.filter(
        (b) => b.status === 'issued' && b.endDatetime < now,
      ).length;

      res.json({
        role: 'admin',
        stats: {
          totalEquipment,
          availableEquipment,
          pendingRequests,
          approvedBookings,
          issuedEquipment,
          overdueEquipment,
          damagedEquipment,
        },
      });
      return;
    }

    const myBookings = await db
      .select({ status: bookings.status, endDatetime: bookings.endDatetime })
      .from(bookings)
      .where(eq(bookings.userId, profile.id));

    res.json({
      role: profile.role,
      stats: {
        availableEquipment,
        pendingBookings: myBookings.filter((b) => b.status === 'pending').length,
        approvedBookings: myBookings.filter((b) => b.status === 'approved' || b.status === 'issued').length,
        completedBookings: myBookings.filter((b) => b.status === 'completed').length,
        overdueBookings: myBookings.filter((b) => b.status === 'issued' && b.endDatetime < now).length,
      },
    });
  } catch (error) {
    handleError(res, error, 'Failed to load dashboard metrics.');
  }
});

// ==================== CATEGORIES ====================

app.get('/api/categories', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: categories.id,
        categoryName: categories.categoryName,
        description: categories.description,
        createdAt: categories.createdAt,
        equipmentCount: count(equipment.id),
      })
      .from(categories)
      .leftJoin(equipment, and(eq(equipment.categoryId, categories.id), ne(equipment.availabilityStatus, 'archived')))
      .groupBy(categories.id)
      .orderBy(categories.categoryName);
    res.json({ categories: rows });
  } catch (error) {
    handleError(res, error, 'Failed to fetch categories.');
  }
});

app.post('/api/categories', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { categoryName, description } = req.body ?? {};
    const cleanName = typeof categoryName === 'string' ? categoryName.trim() : '';
    if (!cleanName) throw new HttpError(400, 'Category name is required.');

    const [created] = await db
      .insert(categories)
      .values({
        categoryName: cleanName,
        description: typeof description === 'string' ? description.trim() : '',
      })
      .returning();

    await recordActivity(req.profile!.id, 'CATEGORY_CREATED', `Created category "${created.categoryName}".`);
    res.status(201).json({ category: created });
  } catch (error) {
    handleError(res, error, 'Failed to create category.');
  }
});

app.patch('/api/categories/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const { categoryName, description } = req.body ?? {};
    const updates: Partial<typeof categories.$inferInsert> = {};
    if (typeof categoryName === 'string' && categoryName.trim()) {
      updates.categoryName = categoryName.trim();
    }
    if (typeof description === 'string') {
      updates.description = description.trim();
    }
    const [updated] = await db.update(categories).set(updates).where(eq(categories.id, id)).returning();
    if (!updated) throw new HttpError(404, 'Category not found.');
    await recordActivity(req.profile!.id, 'CATEGORY_UPDATED', `Updated category "${updated.categoryName}".`);
    res.json({ category: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update category.');
  }
});

app.delete('/api/categories/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const [{ value: inUse }] = await db
      .select({ value: count() })
      .from(equipment)
      .where(eq(equipment.categoryId, id));
    if (inUse > 0) {
      throw new HttpError(409, 'Cannot delete a category that still has equipment assigned.');
    }
    const [deleted] = await db.delete(categories).where(eq(categories.id, id)).returning();
    if (!deleted) throw new HttpError(404, 'Category not found.');
    await recordActivity(req.profile!.id, 'CATEGORY_DELETED', `Deleted category "${deleted.categoryName}".`);
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to delete category.');
  }
});

// ==================== EQUIPMENT ====================

app.get('/api/equipment', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'].trim() : '';
    const categoryId = typeof req.query['categoryId'] === 'string' ? req.query['categoryId'].trim() : '';
    const status = typeof req.query['status'] === 'string' ? req.query['status'].trim() : '';
    const includeArchived = req.query['includeArchived'] === 'true' && req.profile!.role === 'admin';

    const conditions = [];
    if (!includeArchived) {
      conditions.push(ne(equipment.availabilityStatus, 'archived'));
    }
    if (categoryId) conditions.push(eq(equipment.categoryId, categoryId));
    if (status) conditions.push(eq(equipment.availabilityStatus, status));
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(equipment.equipmentName, q),
          ilike(equipment.assetCode, q),
          ilike(equipment.brand, q),
          ilike(equipment.model, q),
        )!,
      );
    }

    const rows = await db
      .select({
        id: equipment.id,
        categoryId: equipment.categoryId,
        categoryName: categories.categoryName,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        brand: equipment.brand,
        model: equipment.model,
        description: equipment.description,
        imageUrl: equipment.imageUrl,
        condition: equipment.condition,
        availabilityStatus: equipment.availabilityStatus,
        location: equipment.location,
        createdAt: equipment.createdAt,
        updatedAt: equipment.updatedAt,
      })
      .from(equipment)
      .innerJoin(categories, eq(equipment.categoryId, categories.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(equipment.assetCode);

    res.json({ equipment: rows });
  } catch (error) {
    handleError(res, error, 'Failed to fetch equipment catalog.');
  }
});

app.get('/api/equipment/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const [item] = await db
      .select({
        id: equipment.id,
        categoryId: equipment.categoryId,
        categoryName: categories.categoryName,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        brand: equipment.brand,
        model: equipment.model,
        description: equipment.description,
        imageUrl: equipment.imageUrl,
        condition: equipment.condition,
        availabilityStatus: equipment.availabilityStatus,
        location: equipment.location,
        createdAt: equipment.createdAt,
        updatedAt: equipment.updatedAt,
      })
      .from(equipment)
      .innerJoin(categories, eq(equipment.categoryId, categories.id))
      .where(eq(equipment.id, id))
      .limit(1);

    if (!item) throw new HttpError(404, 'Equipment not found.');

    const upcomingSlots = await db
      .select({
        id: bookings.id,
        startDatetime: bookings.startDatetime,
        endDatetime: bookings.endDatetime,
        status: bookings.status,
      })
      .from(bookings)
      .where(
        and(
          eq(bookings.equipmentId, id),
          inArray(bookings.status, ['approved', 'issued', 'pending']),
          gt(bookings.endDatetime, new Date(Date.now() - 24 * 3600 * 1000)),
        ),
      )
      .orderBy(bookings.startDatetime);

    const damages =
      req.profile!.role === 'admin'
        ? await db
            .select()
            .from(damageReports)
            .where(eq(damageReports.equipmentId, id))
            .orderBy(desc(damageReports.reportedAt))
        : [];

    res.json({ equipment: item, slots: upcomingSlots, damageReports: damages });
  } catch (error) {
    handleError(res, error, 'Failed to load equipment details.');
  }
});

app.post('/api/equipment', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const {
      categoryId,
      equipmentName,
      assetCode,
      brand,
      model,
      description,
      imageUrl,
      condition,
      availabilityStatus,
      location,
    } = req.body ?? {};

    if (!categoryId || !equipmentName?.trim() || !assetCode?.trim() || !brand?.trim() || !model?.trim()) {
      throw new HttpError(400, 'Category, equipment name, asset code, brand, and model are required.');
    }

    const safeUrl = validateImageUrl(imageUrl);

    const [created] = await db
      .insert(equipment)
      .values({
        categoryId,
        equipmentName: equipmentName.trim(),
        assetCode: assetCode.trim().toUpperCase(),
        brand: brand.trim(),
        model: model.trim(),
        description: typeof description === 'string' ? description.trim() : '',
        imageUrl: safeUrl,
        condition: ['excellent', 'good', 'fair', 'damaged'].includes(condition) ? condition : 'excellent',
        availabilityStatus: ['available', 'maintenance', 'damaged', 'archived'].includes(availabilityStatus)
          ? availabilityStatus
          : 'available',
        location: typeof location === 'string' && location.trim() ? location.trim() : 'Main Engineering & Media Lab',
      })
      .returning();

    await recordActivity(
      req.profile!.id,
      'EQUIPMENT_ADDED',
      `Added ${created.assetCode} — ${created.equipmentName}.`,
    );
    res.status(201).json({ equipment: created });
  } catch (error) {
    handleError(res, error, 'Failed to add equipment.');
  }
});

app.patch('/api/equipment/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const body = req.body ?? {};
    const updates: Partial<typeof equipment.$inferInsert> = { updatedAt: new Date() };

    if (typeof body.categoryId === 'string' && body.categoryId) updates.categoryId = body.categoryId;
    if (typeof body.equipmentName === 'string' && body.equipmentName.trim()) {
      updates.equipmentName = body.equipmentName.trim();
    }
    if (typeof body.assetCode === 'string' && body.assetCode.trim()) {
      updates.assetCode = body.assetCode.trim().toUpperCase();
    }
    if (typeof body.brand === 'string' && body.brand.trim()) updates.brand = body.brand.trim();
    if (typeof body.model === 'string' && body.model.trim()) updates.model = body.model.trim();
    if (typeof body.description === 'string') updates.description = body.description.trim();
    if (typeof body.location === 'string' && body.location.trim()) updates.location = body.location.trim();
    if (typeof body.imageUrl === 'string') updates.imageUrl = validateImageUrl(body.imageUrl);
    if (['excellent', 'good', 'fair', 'damaged'].includes(body.condition)) {
      updates.condition = body.condition;
    }
    if (['available', 'issued', 'maintenance', 'damaged', 'archived'].includes(body.availabilityStatus)) {
      updates.availabilityStatus = body.availabilityStatus;
    }

    const [updated] = await db.update(equipment).set(updates).where(eq(equipment.id, id)).returning();
    if (!updated) throw new HttpError(404, 'Equipment not found.');

    await recordActivity(
      req.profile!.id,
      'EQUIPMENT_UPDATED',
      `Updated ${updated.assetCode} (${updated.equipmentName}) — status: ${updated.availabilityStatus}.`,
    );
    res.json({ equipment: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update equipment.');
  }
});

app.delete('/api/equipment/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const [{ value: bookingCount }] = await db
      .select({ value: count() })
      .from(bookings)
      .where(eq(bookings.equipmentId, id));

    if (bookingCount > 0) {
      const [archived] = await db
        .update(equipment)
        .set({ availabilityStatus: 'archived', updatedAt: new Date() })
        .where(eq(equipment.id, id))
        .returning();
      if (!archived) throw new HttpError(404, 'Equipment not found.');
      await recordActivity(
        req.profile!.id,
        'EQUIPMENT_ARCHIVED',
        `Archived ${archived.assetCode} (preserved historical booking records).`,
      );
      res.json({ ok: true, archived: true });
      return;
    }

    const [deleted] = await db.delete(equipment).where(eq(equipment.id, id)).returning();
    if (!deleted) throw new HttpError(404, 'Equipment not found.');
    await recordActivity(req.profile!.id, 'EQUIPMENT_DELETED', `Deleted ${deleted.assetCode}.`);
    res.json({ ok: true, archived: false });
  } catch (error) {
    handleError(res, error, 'Failed to remove equipment.');
  }
});

// ==================== BOOKINGS & CALENDAR ====================

app.get('/api/bookings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await syncOverdueNotifications();
    const profile = req.profile!;
    const statusFilter = typeof req.query['status'] === 'string' ? req.query['status'].trim() : '';
    const conditions = [];

    if (profile.role !== 'admin') {
      conditions.push(eq(bookings.userId, profile.id));
    }
    if (statusFilter) {
      conditions.push(eq(bookings.status, statusFilter));
    }

    const rows = await db
      .select({
        id: bookings.id,
        userId: bookings.userId,
        equipmentId: bookings.equipmentId,
        startDatetime: bookings.startDatetime,
        endDatetime: bookings.endDatetime,
        purpose: bookings.purpose,
        status: bookings.status,
        requestedAt: bookings.requestedAt,
        updatedAt: bookings.updatedAt,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        equipmentImage: equipment.imageUrl,
        equipmentStatus: equipment.availabilityStatus,
        categoryName: categories.categoryName,
        requesterName: profiles.fullName,
        requesterEmail: profiles.email,
        requesterRegNo: profiles.registrationNo,
        requesterDepartment: profiles.department,
        requesterRole: profiles.role,
        issueId: equipmentIssues.id,
        issuedAt: equipmentIssues.issuedAt,
        conditionBefore: equipmentIssues.conditionBefore,
        returnedAt: equipmentReturns.returnedAt,
        conditionAfter: equipmentReturns.conditionAfter,
      })
      .from(bookings)
      .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
      .innerJoin(categories, eq(equipment.categoryId, categories.id))
      .innerJoin(profiles, eq(bookings.userId, profiles.id))
      .leftJoin(equipmentIssues, eq(equipmentIssues.bookingId, bookings.id))
      .leftJoin(equipmentReturns, eq(equipmentReturns.issueId, equipmentIssues.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(bookings.requestedAt));

    const bookingIds = rows.map((r) => r.id);
    const approvalsMap = new Map<string, { decision: string; remarks: string; decidedAt: Date }>();
    if (bookingIds.length > 0) {
      const approvalRows = await db
        .select()
        .from(bookingApprovals)
        .where(inArray(bookingApprovals.bookingId, bookingIds))
        .orderBy(desc(bookingApprovals.decidedAt));
      for (const a of approvalRows) {
        if (!approvalsMap.has(a.bookingId)) {
          approvalsMap.set(a.bookingId, {
            decision: a.decision,
            remarks: a.remarks,
            decidedAt: a.decidedAt,
          });
        }
      }
    }

    const now = new Date();
    const enriched = rows.map((r) => ({
      ...r,
      approval: approvalsMap.get(r.id) ?? null,
      isOverdue: r.status === 'issued' && !r.returnedAt && r.endDatetime < now,
    }));

    res.json({ bookings: enriched });
  } catch (error) {
    handleError(res, error, 'Failed to load bookings.');
  }
});

app.get('/api/calendar', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const profile = req.profile!;
    const equipmentId = typeof req.query['equipmentId'] === 'string' ? req.query['equipmentId'] : '';
    const conditions = [inArray(bookings.status, ['pending', 'approved', 'issued'])];
    if (equipmentId) conditions.push(eq(bookings.equipmentId, equipmentId));

    const rows = await db
      .select({
        id: bookings.id,
        userId: bookings.userId,
        equipmentId: bookings.equipmentId,
        startDatetime: bookings.startDatetime,
        endDatetime: bookings.endDatetime,
        status: bookings.status,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        requesterName: profiles.fullName,
        requesterRegNo: profiles.registrationNo,
      })
      .from(bookings)
      .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
      .innerJoin(profiles, eq(bookings.userId, profiles.id))
      .where(and(...conditions))
      .orderBy(bookings.startDatetime);

    const events = rows.map((r) => ({
      id: r.id,
      equipmentId: r.equipmentId,
      equipmentName: r.equipmentName,
      assetCode: r.assetCode,
      startDatetime: r.startDatetime,
      endDatetime: r.endDatetime,
      status: r.status,
      isMine: r.userId === profile.id,
      requesterLabel:
        profile.role === 'admin' || r.userId === profile.id
          ? `${r.requesterName} (${r.requesterRegNo})`
          : 'Reserved',
    }));

    res.json({ events });
  } catch (error) {
    handleError(res, error, 'Failed to load booking calendar.');
  }
});

app.post('/api/bookings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const profile = req.profile!;
    const { equipmentId, startDatetime, endDatetime, purpose } = req.body ?? {};
    if (!equipmentId || !startDatetime || !endDatetime || !purpose) {
      throw new HttpError(400, 'Equipment, start time, end time, and purpose are required.');
    }

    const created = await createBookingRequest({
      userId: profile.id,
      userName: profile.fullName,
      equipmentId: String(equipmentId),
      startDatetime: new Date(startDatetime),
      endDatetime: new Date(endDatetime),
      purpose: String(purpose),
    });

    res.status(201).json({ booking: created });
  } catch (error) {
    handleError(res, error, 'Failed to submit booking request.');
  }
});

app.post('/api/bookings/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const profile = req.profile!;
    const [existing] = await db.select().from(bookings).where(eq(bookings.id, id)).limit(1);
    if (!existing) throw new HttpError(404, 'Booking not found.');

    const isOwner = existing.userId === profile.id;
    const isAdmin = profile.role === 'admin';
    if (!isOwner && !isAdmin) {
      throw new HttpError(403, 'You are not authorized to cancel this booking.');
    }

    if (isOwner && !isAdmin && existing.status !== 'pending') {
      throw new HttpError(409, 'Only pending booking requests can be cancelled directly.');
    }
    if (isAdmin && !['pending', 'approved'].includes(existing.status)) {
      throw new HttpError(409, `Cannot cancel a booking that is already ${existing.status}.`);
    }

    const [updated] = await db
      .update(bookings)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(and(eq(bookings.id, id), eq(bookings.status, existing.status)))
      .returning();
    if (!updated) throw new HttpError(409, 'Booking status changed. Refresh and try again.');

    await recordActivity(profile.id, 'BOOKING_CANCELLED', `Cancelled booking ${id}.`);
    if (isAdmin && !isOwner) {
      await createNotification(
        existing.userId,
        'Booking Cancelled by Administrator',
        `Your booking request (#${id.slice(0, 8)}) was cancelled by the laboratory administrator.`,
        'booking_cancelled',
      );
    }

    res.json({ booking: updated });
  } catch (error) {
    handleError(res, error, 'Failed to cancel booking.');
  }
});

app.post(
  '/api/bookings/:id/decision',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const id = String(req.params['id']);
      const { decision, remarks } = req.body ?? {};
      if (decision !== 'approved' && decision !== 'rejected') {
        throw new HttpError(400, 'Decision must be "approved" or "rejected".');
      }
      if (decision === 'rejected' && (!remarks || !String(remarks).trim())) {
        throw new HttpError(400, 'Please include rejection remarks for the requester.');
      }

      const updated = await decideBookingTransactional({
        bookingId: id,
        adminId: req.profile!.id,
        decision,
        remarks: typeof remarks === 'string' ? remarks : '',
      });

      res.json({ booking: updated });
    } catch (error) {
      handleError(res, error, 'Failed to process booking decision.');
    }
  },
);

// ==================== ISSUE, RETURN & OVERDUE ====================

app.get('/api/issues', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    await syncOverdueNotifications();
    const now = new Date();

    const approvedReady = await db
      .select({
        bookingId: bookings.id,
        startDatetime: bookings.startDatetime,
        endDatetime: bookings.endDatetime,
        purpose: bookings.purpose,
        equipmentId: equipment.id,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        equipmentCondition: equipment.condition,
        equipmentStatus: equipment.availabilityStatus,
        requesterName: profiles.fullName,
        requesterRegNo: profiles.registrationNo,
        requesterEmail: profiles.email,
      })
      .from(bookings)
      .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
      .innerJoin(profiles, eq(bookings.userId, profiles.id))
      .where(eq(bookings.status, 'approved'))
      .orderBy(bookings.startDatetime);

    const activeIssues = await db
      .select({
        issueId: equipmentIssues.id,
        bookingId: bookings.id,
        issuedAt: equipmentIssues.issuedAt,
        conditionBefore: equipmentIssues.conditionBefore,
        issueRemarks: equipmentIssues.remarks,
        startDatetime: bookings.startDatetime,
        endDatetime: bookings.endDatetime,
        equipmentId: equipment.id,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        requesterId: profiles.id,
        requesterName: profiles.fullName,
        requesterRegNo: profiles.registrationNo,
        requesterEmail: profiles.email,
        returnedAt: equipmentReturns.returnedAt,
        conditionAfter: equipmentReturns.conditionAfter,
        returnRemarks: equipmentReturns.remarks,
      })
      .from(equipmentIssues)
      .innerJoin(bookings, eq(equipmentIssues.bookingId, bookings.id))
      .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
      .innerJoin(profiles, eq(bookings.userId, profiles.id))
      .leftJoin(equipmentReturns, eq(equipmentReturns.issueId, equipmentIssues.id))
      .orderBy(desc(equipmentIssues.issuedAt));

    res.json({
      readyToIssue: approvedReady,
      currentlyIssued: activeIssues
        .filter((i) => !i.returnedAt)
        .map((i) => ({ ...i, isOverdue: i.endDatetime < now })),
      returnHistory: activeIssues
        .filter((i) => Boolean(i.returnedAt))
        .map((i) => ({ ...i, wasOverdue: Boolean(i.returnedAt && i.returnedAt > i.endDatetime) })),
    });
  } catch (error) {
    handleError(res, error, 'Failed to load issue and return records.');
  }
});

app.post('/api/issues', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { bookingId, conditionBefore, remarks } = req.body ?? {};
    if (!bookingId) throw new HttpError(400, 'Booking ID is required.');
    const cond = ['excellent', 'good', 'fair', 'damaged'].includes(conditionBefore)
      ? conditionBefore
      : 'good';

    const issue = await issueEquipmentTransactional({
      bookingId: String(bookingId),
      adminId: req.profile!.id,
      conditionBefore: cond,
      remarks: typeof remarks === 'string' ? remarks : '',
    });

    res.status(201).json({ issue });
  } catch (error) {
    handleError(res, error, 'Failed to issue equipment.');
  }
});

app.post('/api/returns', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { issueId, conditionAfter, remarks, damageDescription, damageSeverity } = req.body ?? {};
    if (!issueId) throw new HttpError(400, 'Issue ID is required.');
    const cond = ['excellent', 'good', 'fair', 'damaged'].includes(conditionAfter)
      ? conditionAfter
      : 'good';
    const sev = ['low', 'medium', 'high', 'critical'].includes(damageSeverity)
      ? damageSeverity
      : 'medium';

    const result = await returnEquipmentTransactional({
      issueId: String(issueId),
      adminId: req.profile!.id,
      conditionAfter: cond,
      remarks: typeof remarks === 'string' ? remarks : '',
      damageDescription: typeof damageDescription === 'string' ? damageDescription : undefined,
      damageSeverity: sev,
    });

    res.status(201).json(result);
  } catch (error) {
    handleError(res, error, 'Failed to record equipment return.');
  }
});

app.post(
  '/api/overdue/:bookingId/notify',
  requireAuth,
  requireAdmin,
  async (req: AuthRequest, res: Response) => {
    try {
      const bookingId = String(req.params['bookingId']);
      const [row] = await db
        .select({
          userId: bookings.userId,
          endDatetime: bookings.endDatetime,
          equipmentName: equipment.equipmentName,
          assetCode: equipment.assetCode,
        })
        .from(bookings)
        .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
        .where(and(eq(bookings.id, bookingId), eq(bookings.status, 'issued')))
        .limit(1);

      if (!row) throw new HttpError(404, 'Active issued booking not found.');

      await createNotification(
        row.userId,
        'Overdue Return Reminder',
        `Urgent: ${row.equipmentName} (${row.assetCode}) was expected back on ${row.endDatetime.toLocaleString()}. Please return it to the lab desk.`,
        'overdue',
      );
      await recordActivity(
        req.profile!.id,
        'OVERDUE_REMINDER_SENT',
        `Sent overdue return reminder for ${row.assetCode} (booking ${bookingId}).`,
      );
      res.json({ ok: true });
    } catch (error) {
      handleError(res, error, 'Failed to send overdue reminder.');
    }
  },
);

// ==================== DAMAGE REPORTS ====================

app.get('/api/damage-reports', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: damageReports.id,
        equipmentId: damageReports.equipmentId,
        bookingId: damageReports.bookingId,
        reportedBy: damageReports.reportedBy,
        damageDescription: damageReports.damageDescription,
        severity: damageReports.severity,
        repairStatus: damageReports.repairStatus,
        reportedAt: damageReports.reportedAt,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
        equipmentStatus: equipment.availabilityStatus,
        reportedByName: profiles.fullName,
      })
      .from(damageReports)
      .innerJoin(equipment, eq(damageReports.equipmentId, equipment.id))
      .innerJoin(profiles, eq(damageReports.reportedBy, profiles.id))
      .orderBy(desc(damageReports.reportedAt));

    res.json({ damageReports: rows });
  } catch (error) {
    handleError(res, error, 'Failed to fetch damage reports.');
  }
});

app.post('/api/damage-reports', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { equipmentId, bookingId, damageDescription, severity, markStatus } = req.body ?? {};
    if (!equipmentId || !damageDescription?.trim()) {
      throw new HttpError(400, 'Equipment and damage description are required.');
    }
    const sev = ['low', 'medium', 'high', 'critical'].includes(severity) ? severity : 'medium';
    const nextEquipStatus = markStatus === 'maintenance' ? 'maintenance' : 'damaged';

    const report = await db.transaction(async (tx) => {
      const [equip] = await tx
        .select()
        .from(equipment)
        .where(eq(equipment.id, String(equipmentId)))
        .limit(1);
      if (!equip) throw new HttpError(404, 'Equipment not found.');

      const [created] = await tx
        .insert(damageReports)
        .values({
          equipmentId: equip.id,
          bookingId: bookingId ? String(bookingId) : null,
          reportedBy: req.profile!.id,
          damageDescription: String(damageDescription).trim(),
          severity: sev,
          repairStatus: 'reported',
        })
        .returning();

      await tx
        .update(equipment)
        .set({
          condition: 'damaged',
          availabilityStatus: nextEquipStatus,
          updatedAt: new Date(),
        })
        .where(eq(equipment.id, equip.id));

      await tx.insert(activityLogs).values({
        userId: req.profile!.id,
        action: 'DAMAGE_REPORTED',
        description: `Logged ${sev} damage report for ${equip.assetCode} (${equip.equipmentName}).`,
      });

      return created;
    });

    res.status(201).json({ damageReport: report });
  } catch (error) {
    handleError(res, error, 'Failed to create damage report.');
  }
});

app.patch('/api/damage-reports/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const { repairStatus, restoreAvailability, restoredCondition } = req.body ?? {};
    if (!['reported', 'in_repair', 'resolved', 'written_off'].includes(repairStatus)) {
      throw new HttpError(400, 'Invalid repair status.');
    }

    const updated = await db.transaction(async (tx) => {
      const [report] = await tx
        .select()
        .from(damageReports)
        .where(eq(damageReports.id, id))
        .limit(1);
      if (!report) throw new HttpError(404, 'Damage report not found.');

      const [saved] = await tx
        .update(damageReports)
        .set({ repairStatus })
        .where(eq(damageReports.id, id))
        .returning();

      if (repairStatus === 'in_repair') {
        await tx
          .update(equipment)
          .set({ availabilityStatus: 'maintenance', updatedAt: new Date() })
          .where(eq(equipment.id, report.equipmentId));
      } else if (repairStatus === 'resolved' && restoreAvailability === true) {
        const cond = ['excellent', 'good', 'fair'].includes(restoredCondition)
          ? restoredCondition
          : 'good';
        await tx
          .update(equipment)
          .set({
            availabilityStatus: 'available',
            condition: cond,
            updatedAt: new Date(),
          })
          .where(eq(equipment.id, report.equipmentId));
      } else if (repairStatus === 'written_off') {
        await tx
          .update(equipment)
          .set({ availabilityStatus: 'archived', condition: 'damaged', updatedAt: new Date() })
          .where(eq(equipment.id, report.equipmentId));
      }

      await tx.insert(activityLogs).values({
        userId: req.profile!.id,
        action: 'DAMAGE_STATUS_UPDATED',
        description: `Updated damage report ${id} to ${repairStatus}${restoreAvailability ? ' and restored equipment availability' : ''}.`,
      });

      return saved;
    });

    res.json({ damageReport: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update damage report.');
  }
});

// ==================== NOTIFICATIONS ====================

app.get('/api/notifications', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.profile!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const unreadCount = rows.filter((n) => !n.isRead).length;
    res.json({ notifications: rows, unreadCount });
  } catch (error) {
    handleError(res, error, 'Failed to fetch notifications.');
  }
});

app.post('/api/notifications/:id/read', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(and(eq(notifications.id, id), eq(notifications.userId, req.profile!.id)));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to update notification.');
  }
});

app.post('/api/notifications/read-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db
      .update(notifications)
      .set({ isRead: true })
      .where(eq(notifications.userId, req.profile!.id));
    res.json({ ok: true });
  } catch (error) {
    handleError(res, error, 'Failed to mark notifications read.');
  }
});

// ==================== USER MANAGEMENT ====================

app.get('/api/users', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'].trim() : '';
    const conditions = [];
    if (search) {
      const q = `%${search}%`;
      conditions.push(
        or(
          ilike(profiles.fullName, q),
          ilike(profiles.email, q),
          ilike(profiles.registrationNo, q),
          ilike(profiles.department, q),
        )!,
      );
    }

    const rows = await db
      .select({
        id: profiles.id,
        fullName: profiles.fullName,
        email: profiles.email,
        registrationNo: profiles.registrationNo,
        department: profiles.department,
        phone: profiles.phone,
        role: profiles.role,
        accountStatus: profiles.accountStatus,
        createdAt: profiles.createdAt,
        bookingCount: count(bookings.id),
      })
      .from(profiles)
      .leftJoin(bookings, eq(bookings.userId, profiles.id))
      .where(conditions.length ? and(...conditions) : undefined)
      .groupBy(profiles.id)
      .orderBy(desc(profiles.createdAt));

    res.json({ users: rows });
  } catch (error) {
    handleError(res, error, 'Failed to fetch users.');
  }
});

app.get('/api/users/:id/bookings', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const userId = String(req.params['id']);
    const rows = await db
      .select({
        id: bookings.id,
        startDatetime: bookings.startDatetime,
        endDatetime: bookings.endDatetime,
        purpose: bookings.purpose,
        status: bookings.status,
        requestedAt: bookings.requestedAt,
        equipmentName: equipment.equipmentName,
        assetCode: equipment.assetCode,
      })
      .from(bookings)
      .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
      .where(eq(bookings.userId, userId))
      .orderBy(desc(bookings.requestedAt));

    res.json({ bookings: rows });
  } catch (error) {
    handleError(res, error, 'Failed to fetch user booking history.');
  }
});

app.post('/api/users/:id/password-reset', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const [user] = await db.select().from(profiles).where(eq(profiles.id, String(req.params.id))).limit(1);
    if (!user) throw new HttpError(404, 'Account not found.');
    if (user.role === 'admin') throw new HttpError(403, 'Administrator passwords cannot be reset here.');
    if (!user.passwordHash) throw new HttpError(400, 'This account signs in with Google. Use Google account recovery.');
    const code = crypto.randomBytes(24).toString('hex');
    await db.transaction(async (tx) => {
      await tx.update(passwordResets).set({ usedAt: new Date() })
        .where(and(eq(passwordResets.profileId, user.id), isNull(passwordResets.usedAt)));
      await tx.insert(passwordResets).values({ profileId: user.id, tokenHash: hashResetToken(code), expiresAt: new Date(Date.now() + 30 * 60_000) });
      await tx.insert(activityLogs).values({ userId: req.profile!.id, action: 'PASSWORD_RESET_ISSUED', description: 'Issued a reset code for ' + user.email });
    });
    res.set('Cache-Control', 'no-store').json({ resetToken: code });
  } catch (error) { handleError(res, error, 'Failed to issue reset code.'); }
});

app.patch('/api/users/:id', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const id = String(req.params['id']);
    const { accountStatus, role } = req.body ?? {};
    if (id === req.profile!.id && (accountStatus === 'inactive' || (role && role !== 'admin'))) {
      throw new HttpError(400, 'You cannot deactivate or demote your own administrator account.');
    }

    const updates: Partial<typeof profiles.$inferInsert> = {};
    if (accountStatus === 'active' || accountStatus === 'inactive') {
      updates.accountStatus = accountStatus;
    }
    if (role === 'student' || role === 'lecturer' || role === 'admin') {
      updates.role = role;
    }

    if (!Object.keys(updates).length) throw new HttpError(400, 'No valid changes provided.');
    const [updated] = await db.update(profiles).set(updates).where(eq(profiles.id, id)).returning();
    if (!updated) throw new HttpError(404, 'User profile not found.');

    await recordActivity(
      req.profile!.id,
      'USER_UPDATED',
      `Updated account ${updated.email}: role=${updated.role}, status=${updated.accountStatus}.`,
    );
    res.json({ user: sanitizeProfile(updated) });
  } catch (error) {
    handleError(res, error, 'Failed to update user.');
  }
});

// ==================== REPORTS, LOGS, SETTINGS & UPLOADS ====================

app.get('/api/reports', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const data = await getFilteredReports({
      startDate: typeof req.query['startDate'] === 'string' ? req.query['startDate'] : undefined,
      endDate: typeof req.query['endDate'] === 'string' ? req.query['endDate'] : undefined,
      categoryId: typeof req.query['categoryId'] === 'string' ? req.query['categoryId'] : undefined,
      search: typeof req.query['search'] === 'string' ? req.query['search'] : undefined,
    });
    res.json(data);
  } catch (error) {
    handleError(res, error, 'Failed to generate reports.');
  }
});

app.get('/api/activity-logs', requireAuth, requireAdmin, async (_req: AuthRequest, res: Response) => {
  try {
    const rows = await db
      .select({
        id: activityLogs.id,
        action: activityLogs.action,
        description: activityLogs.description,
        createdAt: activityLogs.createdAt,
        actorName: profiles.fullName,
        actorEmail: profiles.email,
        actorRole: profiles.role,
      })
      .from(activityLogs)
      .leftJoin(profiles, eq(activityLogs.userId, profiles.id))
      .orderBy(desc(activityLogs.createdAt))
      .limit(150);

    res.json({ logs: rows });
  } catch (error) {
    handleError(res, error, 'Failed to fetch activity logs.');
  }
});

app.get('/api/settings', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    const settings = await getLabSettings();
    res.json({ settings });
  } catch (error) {
    handleError(res, error, 'Failed to load settings.');
  }
});

app.patch('/api/settings', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body ?? {};
    const updates: Partial<typeof labSettings.$inferInsert> = { updatedAt: new Date() };
    if (typeof body.labName === 'string' && body.labName.trim()) updates.labName = body.labName.trim();
    if (typeof body.labCode === 'string' && body.labCode.trim()) updates.labCode = body.labCode.trim();
    if (typeof body.location === 'string' && body.location.trim()) updates.location = body.location.trim();
    if (typeof body.operatingHours === 'string' && body.operatingHours.trim()) {
      updates.operatingHours = body.operatingHours.trim();
    }
    if (typeof body.maxBookingHours === 'number' && body.maxBookingHours >= 1 && body.maxBookingHours <= 720) {
      updates.maxBookingHours = Math.floor(body.maxBookingHours);
    }
    if (
      typeof body.overdueGraceMinutes === 'number' &&
      body.overdueGraceMinutes >= 0 &&
      body.overdueGraceMinutes <= 240
    ) {
      updates.overdueGraceMinutes = Math.floor(body.overdueGraceMinutes);
    }

    await getLabSettings();
    const [updated] = await db
      .update(labSettings)
      .set(updates)
      .where(eq(labSettings.id, 1))
      .returning();

    await recordActivity(req.profile!.id, 'SETTINGS_UPDATED', 'Updated laboratory operational settings.');
    res.json({ settings: updated });
  } catch (error) {
    handleError(res, error, 'Failed to update settings.');
  }
});

app.post('/api/uploads', requireAuth, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const { dataUrl } = req.body ?? {};
    if (typeof dataUrl !== 'string') {
      throw new HttpError(400, 'Image payload is required.');
    }
    const match = /^data:(image\/(png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      throw new HttpError(400, 'Only PNG, JPEG, and WEBP image uploads are supported.');
    }
    const mime = match[2] === 'jpg' ? 'image/jpeg' : match[1];
    const buffer = Buffer.from(match[3], 'base64');
    if (buffer.byteLength > 3 * 1024 * 1024) {
      throw new HttpError(400, 'Image size must be 3 MB or less.');
    }
    if (!buffer.length) throw new HttpError(400, 'Image is empty.');
    const valid = mime === 'image/png' ? buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : mime === 'image/jpeg' ? buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))
      : buffer.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP';
    if (!valid) throw new HttpError(400, 'Image contents do not match its format.');
    const id = crypto.randomUUID();
    await pool.query('INSERT INTO equipment_uploads(id, mime, data) VALUES ($1, $2, $3)', [id, mime, buffer]);
    res.status(201).json({ url: `/api/uploads/${id}` });
  } catch (error) {
    handleError(res, error, 'Image upload failed.');
  }
});

app.get('/api/uploads/:id', requireAuth, async (req, res) => {
  try {
    const id = req.params.id;
    if (!/^[0-9a-f-]{36}$/i.test(id)) { res.sendStatus(404); return; }
    const { rows } = await pool.query('SELECT mime, data FROM equipment_uploads WHERE id = $1', [id]);
    if (!rows[0]) { res.sendStatus(404); return; }
    res.set({ 'Content-Type': rows[0].mime, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, max-age=86400' }).send(rows[0].data);
  } catch (error) { handleError(res, error, 'Failed to load image.'); }
});

function validateImageUrl(url: unknown): string {
  if (typeof url !== 'string' || !url.trim()) return '';
  const trimmed = url.trim();
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/') || /^\/api\/uploads\/[0-9a-f-]{36}$/i.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    throw new HttpError(400, 'Invalid image URL.');
  }
  throw new HttpError(400, 'Unsupported image URL scheme.');
}

function handleError(res: Response, error: unknown, fallbackMessage: string) {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  const code = (error as { code?: string; cause?: { code?: string } })?.cause?.code ?? (error as { code?: string })?.code;
  if (code === '23P01' || code === '23505') { res.status(409).json({ error: 'The record conflicts with an existing booking or resource.' }); return; }
  if (code === '22P02') { res.status(400).json({ error: 'Invalid identifier or input.' }); return; }
  console.error(fallbackMessage, error);
  res.status(500).json({ error: fallbackMessage });
}

// ==================== VITE / STATIC SERVING ====================

app.use('/api', (_req, res) => { res.status(404).json({ error: 'API endpoint not found.' }); });
app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof SyntaxError) { res.status(400).json({ error: 'Invalid JSON body.' }); return; }
  const status = (error as { status?: number })?.status;
  if (status === 413) { res.status(413).json({ error: 'Request is too large.' }); return; }
  handleError(res, error, 'Unexpected server error.');
});
export default app;

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`EquipHub server listening on http://localhost:${PORT}`);
  });
}

if (!process.env.VERCEL && process.env.EQUIPHUB_NO_LISTEN !== 'true' && process.env.EQUIPHUB_EDGE !== 'true') {
  startServer().catch((error) => { console.error('Server startup failed:', error); process.exitCode = 1; });
}
