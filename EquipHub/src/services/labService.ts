import { and, desc, eq, gt, gte, ilike, inArray, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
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
  profiles,
} from '../db/schema.ts';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function getLabSettings() {
  const [row] = await db.select().from(labSettings).where(eq(labSettings.id, 1)).limit(1);
  if (row) return row;
  const [created] = await db
    .insert(labSettings)
    .values({ id: 1 })
    .onConflictDoNothing()
    .returning();
  return (
    created ?? {
      id: 1,
      labName: 'Central Engineering & Media Laboratory',
      labCode: 'LAB-01',
      location: 'Block C, Level 2 — Faculty of Engineering',
      operatingHours: '08:00 AM – 06:00 PM (Mon–Sat)',
      maxBookingHours: 72,
      overdueGraceMinutes: 15,
      updatedAt: new Date(),
    }
  );
}

export async function recordActivity(userId: string | null, action: string, description: string) {
  await db.insert(activityLogs).values({ userId, action, description });
}

export async function createNotification(
  userId: string,
  title: string,
  message: string,
  notificationType: string,
) {
  await db.insert(notifications).values({
    userId,
    title,
    message,
    notificationType,
    isRead: false,
  });
}

export async function syncOverdueNotifications(): Promise<number> {
  const now = new Date();
  const settings = await getLabSettings();
  const overdueCutoff = new Date(now.getTime() - settings.overdueGraceMinutes * 60_000);
  const overdueRows = await db
    .select({
      bookingId: bookings.id,
      userId: bookings.userId,
      endDatetime: bookings.endDatetime,
      equipmentName: equipment.equipmentName,
      assetCode: equipment.assetCode,
    })
    .from(bookings)
    .innerJoin(equipment, eq(bookings.equipmentId, equipment.id))
    .innerJoin(equipmentIssues, eq(equipmentIssues.bookingId, bookings.id))
    .leftJoin(equipmentReturns, eq(equipmentReturns.issueId, equipmentIssues.id))
    .where(
      and(
        eq(bookings.status, 'issued'),
        lt(bookings.endDatetime, overdueCutoff),
        isNull(equipmentReturns.id),
      ),
    );

  let sentCount = 0;
  const twelveHoursAgo = new Date(now.getTime() - 12 * 3600 * 1000);

  for (const row of overdueRows) {
    const recent = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.userId, row.userId),
          eq(notifications.notificationType, 'overdue'),
          gt(notifications.createdAt, twelveHoursAgo),
          ilike(notifications.message, `%${row.assetCode}%`),
        ),
      )
      .limit(1);

    if (recent.length === 0) {
      await createNotification(
        row.userId,
        'Equipment Return Overdue',
        `${row.equipmentName} (${row.assetCode}) was expected back on ${row.endDatetime.toLocaleString()}. Please return it to the lab immediately.`,
        'overdue',
      );
      sentCount += 1;
    }
  }

  return sentCount;
}

export async function createBookingRequest(params: {
  userId: string;
  userName: string;
  equipmentId: string;
  startDatetime: Date;
  endDatetime: Date;
  purpose: string;
}) {
  if (Number.isNaN(params.startDatetime.getTime()) || Number.isNaN(params.endDatetime.getTime())) {
    throw new HttpError(400, 'Valid start and end dates are required.');
  }
  if (params.endDatetime <= params.startDatetime) {
    throw new HttpError(400, 'Return date and time must be after the start date and time.');
  }
  if (params.startDatetime.getTime() < Date.now() - 5 * 60 * 1000) {
    throw new HttpError(400, 'Booking start time cannot be in the past.');
  }
  const purpose = params.purpose.trim();
  if (purpose.length < 5) {
    throw new HttpError(400, 'Please provide a clear academic purpose (at least 5 characters).');
  }

  const settings = await getLabSettings();
  const durationHours =
    (params.endDatetime.getTime() - params.startDatetime.getTime()) / (1000 * 60 * 60);
  if (durationHours > settings.maxBookingHours) {
    throw new HttpError(
      400,
      `Booking duration cannot exceed the laboratory limit of ${settings.maxBookingHours} hours.`,
    );
  }

  const [item] = await db
    .select()
    .from(equipment)
    .where(eq(equipment.id, params.equipmentId))
    .limit(1);

  if (!item) {
    throw new HttpError(404, 'Equipment record not found.');
  }
  if (['maintenance', 'damaged', 'archived'].includes(item.availabilityStatus)) {
    throw new HttpError(
      409,
      `${item.equipmentName} (${item.assetCode}) is currently marked as ${item.availabilityStatus} and cannot be booked.`,
    );
  }

  // Overlap check: existing.start_datetime < new.end_datetime AND existing.end_datetime > new.start_datetime
  const overlapping = await db
    .select({
      id: bookings.id,
      startDatetime: bookings.startDatetime,
      endDatetime: bookings.endDatetime,
      status: bookings.status,
    })
    .from(bookings)
    .where(
      and(
        eq(bookings.equipmentId, params.equipmentId),
        inArray(bookings.status, ['approved', 'issued']),
        lt(bookings.startDatetime, params.endDatetime),
        gt(bookings.endDatetime, params.startDatetime),
      ),
    )
    .limit(1);

  if (overlapping[0]) {
    throw new HttpError(
      409,
      `Time slot conflicts with an existing ${overlapping[0].status} reservation (${overlapping[0].startDatetime.toLocaleString()} – ${overlapping[0].endDatetime.toLocaleString()}).`,
    );
  }

  const [created] = await db
    .insert(bookings)
    .values({
      userId: params.userId,
      equipmentId: params.equipmentId,
      startDatetime: params.startDatetime,
      endDatetime: params.endDatetime,
      purpose,
      status: 'pending',
    })
    .returning();

  await createNotification(
    params.userId,
    'Booking Request Submitted',
    `Your request for ${item.equipmentName} (${item.assetCode}) has been submitted for administrator review.`,
    'booking_submitted',
  );

  const admins = await db
    .select({ id: profiles.id })
    .from(profiles)
    .where(and(eq(profiles.role, 'admin'), eq(profiles.accountStatus, 'active')));

  for (const admin of admins) {
    if (admin.id !== params.userId) {
      await createNotification(
        admin.id,
        'New Booking Request',
        `${params.userName} requested ${item.equipmentName} (${item.assetCode}).`,
        'booking_request',
      );
    }
  }

  await recordActivity(
    params.userId,
    'BOOKING_REQUESTED',
    `Requested ${item.assetCode} (${item.equipmentName}) from ${params.startDatetime.toISOString()} to ${params.endDatetime.toISOString()}.`,
  );

  return created;
}

export async function decideBookingTransactional(params: {
  bookingId: string;
  adminId: string;
  decision: 'approved' | 'rejected';
  remarks: string;
}) {
  return await db.transaction(async (tx) => {
    // Lock the booking row first
    const lockedBookingResult = await tx.execute(
      sql`SELECT id, user_id, equipment_id, start_datetime, end_datetime, status FROM bookings WHERE id = ${params.bookingId} FOR UPDATE`,
    );
    const lockedBooking = lockedBookingResult.rows[0] as
      | {
          id: string;
          user_id: string;
          equipment_id: string;
          start_datetime: string | Date;
          end_datetime: string | Date;
          status: string;
        }
      | undefined;

    if (!lockedBooking) {
      throw new HttpError(404, 'Booking request not found.');
    }
    if (lockedBooking.user_id === params.adminId) {
      throw new HttpError(403, 'Users cannot approve or reject their own booking requests.');
    }
    if (lockedBooking.status !== 'pending') {
      throw new HttpError(
        409,
        `Booking is currently '${lockedBooking.status}' and can no longer be reviewed.`,
      );
    }

    // Lock the equipment row to serialize concurrent admin approvals for the same physical asset
    const lockedEquipResult = await tx.execute(
      sql`SELECT id, equipment_name, asset_code, availability_status FROM equipment WHERE id = ${lockedBooking.equipment_id} FOR UPDATE`,
    );
    const lockedEquip = lockedEquipResult.rows[0] as
      | {
          id: string;
          equipment_name: string;
          asset_code: string;
          availability_status: string;
        }
      | undefined;

    if (!lockedEquip) {
      throw new HttpError(404, 'Associated equipment no longer exists.');
    }

    const startDt = new Date(lockedBooking.start_datetime);
    const endDt = new Date(lockedBooking.end_datetime);

    if (params.decision === 'approved') {
      if (endDt <= new Date()) throw new HttpError(409, 'This booking period has ended.');
      if (['maintenance', 'damaged', 'archived'].includes(lockedEquip.availability_status)) {
        throw new HttpError(
          409,
          `Cannot approve: ${lockedEquip.equipment_name} (${lockedEquip.asset_code}) is currently ${lockedEquip.availability_status}.`,
        );
      }

      // Check overlapping approved or issued reservations
      const conflicts = await tx
        .select({
          id: bookings.id,
          startDatetime: bookings.startDatetime,
          endDatetime: bookings.endDatetime,
          status: bookings.status,
        })
        .from(bookings)
        .where(
          and(
            eq(bookings.equipmentId, lockedEquip.id),
            ne(bookings.id, lockedBooking.id),
            inArray(bookings.status, ['approved', 'issued']),
            lt(bookings.startDatetime, endDt),
            gt(bookings.endDatetime, startDt),
          ),
        )
        .limit(1);

      if (conflicts[0]) {
        throw new HttpError(
          409,
          `Conflict detected: ${lockedEquip.asset_code} already has an ${conflicts[0].status} booking from ${conflicts[0].startDatetime.toLocaleString()} to ${conflicts[0].endDatetime.toLocaleString()}.`,
        );
      }

      // Check if equipment is currently unreturned / actively issued and starts before or during now
      if (lockedEquip.availability_status === 'issued' && startDt <= new Date()) {
        throw new HttpError(
          409,
          `Cannot approve immediate slot: ${lockedEquip.asset_code} is currently issued and has not been returned yet.`,
        );
      }
    }

    const [updated] = await tx
      .update(bookings)
      .set({
        status: params.decision,
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, lockedBooking.id))
      .returning();

    await tx.insert(bookingApprovals).values({
      bookingId: lockedBooking.id,
      adminId: params.adminId,
      decision: params.decision,
      remarks: params.remarks.trim(),
    });

    if (params.decision === 'approved') {
      await tx.insert(notifications).values({
        userId: lockedBooking.user_id,
        title: 'Booking Approved & Ready',
        message: `Your reservation for ${lockedEquip.equipment_name} (${lockedEquip.asset_code}) has been approved.${params.remarks ? ` Remarks: ${params.remarks}` : ''}`,
        notificationType: 'booking_approved',
        isRead: false,
      });
    } else {
      await tx.insert(notifications).values({
        userId: lockedBooking.user_id,
        title: 'Booking Request Rejected',
        message: `Your request for ${lockedEquip.equipment_name} (${lockedEquip.asset_code}) was declined.${params.remarks ? ` Reason: ${params.remarks}` : ''}`,
        notificationType: 'booking_rejected',
        isRead: false,
      });
    }

    await tx.insert(activityLogs).values({
      userId: params.adminId,
      action: params.decision === 'approved' ? 'BOOKING_APPROVED' : 'BOOKING_REJECTED',
      description: `${params.decision.toUpperCase()} booking ${lockedBooking.id} for ${lockedEquip.asset_code}. ${params.remarks}`.trim(),
    });

    return updated;
  });
}

export async function issueEquipmentTransactional(params: {
  bookingId: string;
  adminId: string;
  conditionBefore: 'excellent' | 'good' | 'fair' | 'damaged';
  remarks: string;
}) {
  return await db.transaction(async (tx) => {
    const lockedBookingRes = await tx.execute(
      sql`SELECT id, user_id, equipment_id, status, start_datetime, end_datetime FROM bookings WHERE id = ${params.bookingId} FOR UPDATE`,
    );
    const lockedBooking = lockedBookingRes.rows[0] as
      | { id: string; user_id: string; equipment_id: string; status: string; start_datetime: Date; end_datetime: Date }
      | undefined;

    if (!lockedBooking) throw new HttpError(404, 'Booking not found.');
    if (lockedBooking.status !== 'approved') {
      throw new HttpError(409, `Only approved bookings can be issued (current status: ${lockedBooking.status}).`);
    }

    const now = new Date();
    if (now < new Date(lockedBooking.start_datetime) || now >= new Date(lockedBooking.end_datetime)) {
      throw new HttpError(409, 'Equipment can only be issued during the approved booking period.');
    }

    const lockedEquipRes = await tx.execute(
      sql`SELECT id, equipment_name, asset_code, availability_status FROM equipment WHERE id = ${lockedBooking.equipment_id} FOR UPDATE`,
    );
    const lockedEquip = lockedEquipRes.rows[0] as
      | { id: string; equipment_name: string; asset_code: string; availability_status: string }
      | undefined;

    if (!lockedEquip) throw new HttpError(404, 'Equipment not found.');
    if (lockedEquip.availability_status !== 'available') {
      throw new HttpError(
        409,
        `${lockedEquip.equipment_name} (${lockedEquip.asset_code}) is currently ${lockedEquip.availability_status} and cannot be issued until returned or repaired.`,
      );
    }

    const [issue] = await tx
      .insert(equipmentIssues)
      .values({
        bookingId: lockedBooking.id,
        issuedBy: params.adminId,
        conditionBefore: params.conditionBefore,
        remarks: params.remarks.trim(),
      })
      .returning();

    await tx
      .update(bookings)
      .set({ status: 'issued', updatedAt: new Date() })
      .where(eq(bookings.id, lockedBooking.id));

    await tx
      .update(equipment)
      .set({ availabilityStatus: 'issued', condition: params.conditionBefore, updatedAt: new Date() })
      .where(eq(equipment.id, lockedEquip.id));

    await tx.insert(notifications).values({
      userId: lockedBooking.user_id,
      title: 'Equipment Issued',
      message: `${lockedEquip.equipment_name} (${lockedEquip.asset_code}) has been issued to you. Please return it on time in ${params.conditionBefore} condition.`,
      notificationType: 'issued',
      isRead: false,
    });

    await tx.insert(activityLogs).values({
      userId: params.adminId,
      action: 'EQUIPMENT_ISSUED',
      description: `Issued ${lockedEquip.asset_code} (${lockedEquip.equipment_name}) for booking ${lockedBooking.id}.`,
    });

    return issue;
  });
}

export async function returnEquipmentTransactional(params: {
  issueId: string;
  adminId: string;
  conditionAfter: 'excellent' | 'good' | 'fair' | 'damaged';
  remarks: string;
  damageDescription?: string;
  damageSeverity?: 'low' | 'medium' | 'high' | 'critical';
}) {
  return await db.transaction(async (tx) => {
    const [issue] = await tx
      .select()
      .from(equipmentIssues)
      .where(eq(equipmentIssues.id, params.issueId))
      .limit(1)
      .for('update');

    if (!issue) throw new HttpError(404, 'Equipment issue record not found.');

    const existingReturn = await tx
      .select({ id: equipmentReturns.id })
      .from(equipmentReturns)
      .where(eq(equipmentReturns.issueId, issue.id))
      .limit(1);

    if (existingReturn[0]) {
      throw new HttpError(409, 'This equipment issue has already been returned.');
    }

    const [booking] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, issue.bookingId))
      .limit(1);
    if (!booking) throw new HttpError(404, 'Associated booking not found.');

    const [equip] = await tx
      .select()
      .from(equipment)
      .where(eq(equipment.id, booking.equipmentId))
      .limit(1);
    if (!equip) throw new HttpError(404, 'Associated equipment not found.');

    const returnedAt = new Date();
    const settings = await getLabSettings();
    const wasOverdue = returnedAt.getTime() > booking.endDatetime.getTime() + settings.overdueGraceMinutes * 60_000;

    const [returnRecord] = await tx
      .insert(equipmentReturns)
      .values({
        issueId: issue.id,
        receivedBy: params.adminId,
        returnedAt,
        conditionAfter: params.conditionAfter,
        remarks: params.remarks.trim(),
      })
      .returning();

    await tx
      .update(bookings)
      .set({ status: 'completed', updatedAt: returnedAt })
      .where(eq(bookings.id, booking.id));

    const newAvailability = params.conditionAfter === 'damaged' ? 'damaged' : 'available';
    await tx
      .update(equipment)
      .set({
        condition: params.conditionAfter,
        availabilityStatus: newAvailability,
        updatedAt: returnedAt,
      })
      .where(eq(equipment.id, equip.id));

    if (params.conditionAfter === 'damaged') {
      await tx.insert(damageReports).values({
        equipmentId: equip.id,
        bookingId: booking.id,
        reportedBy: params.adminId,
        damageDescription:
          params.damageDescription?.trim() ||
          params.remarks.trim() ||
          'Damage noted during return inspection.',
        severity: params.damageSeverity ?? 'medium',
        repairStatus: 'reported',
      });

      await tx.insert(notifications).values({
        userId: booking.userId,
        title: 'Damage Logged on Return',
        message: `${equip.equipmentName} (${equip.assetCode}) was returned with condition marked as damaged. The lab assistant has logged a damage report.`,
        notificationType: 'damage',
        isRead: false,
      });
    } else {
      await tx.insert(notifications).values({
        userId: booking.userId,
        title: 'Equipment Return Recorded',
        message: `Return confirmed for ${equip.equipmentName} (${equip.assetCode})${wasOverdue ? ' (returned past scheduled end time)' : ''}.`,
        notificationType: 'returned',
        isRead: false,
      });
    }

    await tx.insert(activityLogs).values({
      userId: params.adminId,
      action: 'EQUIPMENT_RETURNED',
      description: `Received return of ${equip.assetCode} in ${params.conditionAfter} condition${wasOverdue ? ' [OVERDUE RETURN]' : ''}.`,
    });

    return { returnRecord, wasOverdue };
  });
}

export async function getFilteredReports(filters: {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
  search?: string;
}) {
  const conditions = [];
  if (filters.startDate) {
    const d = new Date(filters.startDate);
    if (!Number.isNaN(d.getTime())) conditions.push(gte(bookings.startDatetime, d));
  }
  if (filters.endDate) {
    const d = new Date(filters.endDate);
    if (!Number.isNaN(d.getTime())) {
      d.setHours(23, 59, 59, 999);
      conditions.push(lte(bookings.startDatetime, d));
    }
  }
  if (filters.categoryId) {
    conditions.push(eq(equipment.categoryId, filters.categoryId));
  }
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    conditions.push(
      or(
        ilike(equipment.equipmentName, q),
        ilike(equipment.assetCode, q),
        ilike(profiles.fullName, q),
        ilike(profiles.registrationNo, q),
      )!,
    );
  }

  const bookingRows = await db
    .select({
      id: bookings.id,
      status: bookings.status,
      startDatetime: bookings.startDatetime,
      endDatetime: bookings.endDatetime,
      requestedAt: bookings.requestedAt,
      purpose: bookings.purpose,
      equipmentId: equipment.id,
      equipmentName: equipment.equipmentName,
      assetCode: equipment.assetCode,
      categoryName: categories.categoryName,
      userName: profiles.fullName,
      registrationNo: profiles.registrationNo,
      userRole: profiles.role,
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

  const equipConditions = [];
  if (filters.categoryId) equipConditions.push(eq(equipment.categoryId, filters.categoryId));
  if (filters.search && filters.search.trim()) {
    const q = `%${filters.search.trim()}%`;
    equipConditions.push(or(ilike(equipment.equipmentName, q), ilike(equipment.assetCode, q))!);
  }

  const equipmentRows = await db
    .select({
      id: equipment.id,
      equipmentName: equipment.equipmentName,
      assetCode: equipment.assetCode,
      brand: equipment.brand,
      model: equipment.model,
      condition: equipment.condition,
      availabilityStatus: equipment.availabilityStatus,
      categoryName: categories.categoryName,
    })
    .from(equipment)
    .innerJoin(categories, eq(equipment.categoryId, categories.id))
    .where(equipConditions.length ? and(...equipConditions) : undefined)
    .orderBy(equipment.assetCode);

  const damageRows = await db
    .select({
      id: damageReports.id,
      equipmentName: equipment.equipmentName,
      assetCode: equipment.assetCode,
      categoryName: categories.categoryName,
      damageDescription: damageReports.damageDescription,
      severity: damageReports.severity,
      repairStatus: damageReports.repairStatus,
      reportedAt: damageReports.reportedAt,
      reportedByName: profiles.fullName,
    })
    .from(damageReports)
    .innerJoin(equipment, eq(damageReports.equipmentId, equipment.id))
    .innerJoin(categories, eq(equipment.categoryId, categories.id))
    .innerJoin(profiles, eq(damageReports.reportedBy, profiles.id))
    .where(equipConditions.length ? and(...equipConditions) : undefined)
    .orderBy(desc(damageReports.reportedAt));

  const now = new Date();
  const availabilitySummary = equipmentRows.reduce<Record<string, number>>((acc, item) => {
    acc[item.availabilityStatus] = (acc[item.availabilityStatus] ?? 0) + 1;
    return acc;
  }, {});

  const bookingStatusSummary = bookingRows.reduce<Record<string, number>>((acc, item) => {
    acc[item.status] = (acc[item.status] ?? 0) + 1;
    return acc;
  }, {});

  const freqMap = new Map<string, { assetCode: string; equipmentName: string; categoryName: string; count: number }>();
  for (const row of bookingRows) {
    const cur = freqMap.get(row.equipmentId) ?? {
      assetCode: row.assetCode,
      equipmentName: row.equipmentName,
      categoryName: row.categoryName,
      count: 0,
    };
    cur.count += 1;
    freqMap.set(row.equipmentId, cur);
  }
  const mostFrequentlyBooked = Array.from(freqMap.values()).sort((a, b) => b.count - a.count);

  const overdueRows = bookingRows.filter(
    (b) =>
      (b.status === 'issued' && b.endDatetime < now) ||
      (b.status === 'completed' && b.returnedAt && b.returnedAt > b.endDatetime),
  );

  const userActivityMap = new Map<
    string,
    { userName: string; registrationNo: string; role: string; totalBookings: number; completed: number; overdueCount: number }
  >();
  for (const row of bookingRows) {
    const key = `${row.registrationNo}|${row.userName}`;
    const cur = userActivityMap.get(key) ?? {
      userName: row.userName,
      registrationNo: row.registrationNo,
      role: row.userRole,
      totalBookings: 0,
      completed: 0,
      overdueCount: 0,
    };
    cur.totalBookings += 1;
    if (row.status === 'completed') cur.completed += 1;
    if (
      (row.status === 'issued' && row.endDatetime < now) ||
      (row.returnedAt && row.returnedAt > row.endDatetime)
    ) {
      cur.overdueCount += 1;
    }
    userActivityMap.set(key, cur);
  }

  return {
    totals: {
      equipmentCount: equipmentRows.length,
      bookingCount: bookingRows.length,
      overdueCount: overdueRows.length,
      damageCount: damageRows.length,
    },
    availabilitySummary,
    bookingStatusSummary,
    mostFrequentlyBooked,
    overdueRows,
    damageRows,
    equipmentRows,
    bookingRows,
    userActivity: Array.from(userActivityMap.values()).sort((a, b) => b.totalBookings - a.totalBookings),
  };
}
