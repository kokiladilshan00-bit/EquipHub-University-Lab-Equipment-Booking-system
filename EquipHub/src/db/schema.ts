import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable(
  'profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    firebaseUid: text('firebase_uid').unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash'),
    registrationNo: text('registration_no').notNull(),
    department: text('department').notNull(),
    phone: text('phone').notNull().default(''),
    role: text('role').notNull().default('student'),
    accountStatus: text('account_status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('profiles_role_check', sql`${table.role} IN ('student', 'lecturer', 'admin')`),
    check('profiles_status_check', sql`${table.accountStatus} IN ('active', 'inactive')`),
    index('idx_profiles_role').on(table.role),
    index('idx_profiles_email').on(table.email),
  ],
);

export const categories = pgTable('categories', {
  id: uuid('id').defaultRandom().primaryKey(),
  categoryName: text('category_name').notNull().unique(),
  description: text('description').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const equipment = pgTable(
  'equipment',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    categoryId: uuid('category_id')
      .references(() => categories.id, { onDelete: 'restrict' })
      .notNull(),
    equipmentName: text('equipment_name').notNull(),
    assetCode: text('asset_code').notNull().unique(),
    brand: text('brand').notNull(),
    model: text('model').notNull(),
    description: text('description').notNull().default(''),
    imageUrl: text('image_url').notNull().default(''),
    condition: text('condition').notNull().default('excellent'),
    availabilityStatus: text('availability_status').notNull().default('available'),
    location: text('location').notNull().default('Main Engineering & Media Lab'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check(
      'equipment_condition_check',
      sql`${table.condition} IN ('excellent', 'good', 'fair', 'damaged')`,
    ),
    check(
      'equipment_availability_check',
      sql`${table.availabilityStatus} IN ('available', 'issued', 'maintenance', 'damaged', 'archived')`,
    ),
    index('idx_equipment_category').on(table.categoryId),
    index('idx_equipment_status').on(table.availabilityStatus),
  ],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    equipmentId: uuid('equipment_id')
      .references(() => equipment.id, { onDelete: 'cascade' })
      .notNull(),
    startDatetime: timestamp('start_datetime', { withTimezone: true }).notNull(),
    endDatetime: timestamp('end_datetime', { withTimezone: true }).notNull(),
    purpose: text('purpose').notNull(),
    status: text('status').notNull().default('pending'),
    requestedAt: timestamp('requested_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('bookings_time_order_check', sql`${table.endDatetime} > ${table.startDatetime}`),
    check(
      'bookings_status_check',
      sql`${table.status} IN ('pending', 'approved', 'rejected', 'issued', 'completed', 'cancelled')`,
    ),
    index('idx_bookings_user').on(table.userId),
    index('idx_bookings_equipment_window').on(
      table.equipmentId,
      table.startDatetime,
      table.endDatetime,
    ),
    index('idx_bookings_status').on(table.status),
  ],
);

export const bookingApprovals = pgTable(
  'booking_approvals',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    adminId: uuid('admin_id')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    decision: text('decision').notNull(),
    remarks: text('remarks').notNull().default(''),
    decidedAt: timestamp('decided_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('booking_approvals_decision_check', sql`${table.decision} IN ('approved', 'rejected')`),
    index('idx_booking_approvals_booking').on(table.bookingId),
  ],
);

export const equipmentIssues = pgTable(
  'equipment_issues',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    issuedBy: uuid('issued_by')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    issuedAt: timestamp('issued_at', { withTimezone: true }).defaultNow().notNull(),
    conditionBefore: text('condition_before').notNull(),
    remarks: text('remarks').notNull().default(''),
  },
  (table) => [index('idx_equipment_issues_booking').on(table.bookingId)],
);

export const equipmentReturns = pgTable(
  'equipment_returns',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    issueId: uuid('issue_id')
      .references(() => equipmentIssues.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    receivedBy: uuid('received_by')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    returnedAt: timestamp('returned_at', { withTimezone: true }).defaultNow().notNull(),
    conditionAfter: text('condition_after').notNull(),
    remarks: text('remarks').notNull().default(''),
  },
  (table) => [index('idx_equipment_returns_issue').on(table.issueId)],
);

export const damageReports = pgTable(
  'damage_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    equipmentId: uuid('equipment_id')
      .references(() => equipment.id, { onDelete: 'cascade' })
      .notNull(),
    bookingId: uuid('booking_id').references(() => bookings.id, { onDelete: 'set null' }),
    reportedBy: uuid('reported_by')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    damageDescription: text('damage_description').notNull(),
    severity: text('severity').notNull().default('medium'),
    repairStatus: text('repair_status').notNull().default('reported'),
    reportedAt: timestamp('reported_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('damage_severity_check', sql`${table.severity} IN ('low', 'medium', 'high', 'critical')`),
    check(
      'damage_repair_status_check',
      sql`${table.repairStatus} IN ('reported', 'in_repair', 'resolved', 'written_off')`,
    ),
    index('idx_damage_reports_equipment').on(table.equipmentId),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    message: text('message').notNull(),
    notificationType: text('notification_type').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_notifications_user_read').on(table.userId, table.isRead),
  ],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => profiles.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    description: text('description').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_activity_logs_created').on(table.createdAt)],
);

export const labSettings = pgTable('lab_settings', {
  id: integer('id').primaryKey().default(1),
  labName: text('lab_name').notNull().default('Central Engineering & Media Laboratory'),
  labCode: text('lab_code').notNull().default('LAB-01'),
  location: text('location').notNull().default('Block C, Level 2 — Faculty of Engineering'),
  operatingHours: text('operating_hours').notNull().default('08:00 AM – 06:00 PM (Mon–Sat)'),
  maxBookingHours: integer('max_booking_hours').notNull().default(72),
  overdueGraceMinutes: integer('overdue_grace_minutes').notNull().default(15),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const passwordResets = pgTable(
  'password_resets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    profileId: uuid('profile_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_password_resets_profile').on(table.profileId)],
);

export const profilesRelations = relations(profiles, ({ many }) => ({
  bookings: many(bookings),
  notifications: many(notifications),
  activityLogs: many(activityLogs),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  equipment: many(equipment),
}));

export const equipmentRelations = relations(equipment, ({ one, many }) => ({
  category: one(categories, {
    fields: [equipment.categoryId],
    references: [categories.id],
  }),
  bookings: many(bookings),
  damageReports: many(damageReports),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  user: one(profiles, {
    fields: [bookings.userId],
    references: [profiles.id],
  }),
  equipment: one(equipment, {
    fields: [bookings.equipmentId],
    references: [equipment.id],
  }),
  approvals: many(bookingApprovals),
  issue: one(equipmentIssues, {
    fields: [bookings.id],
    references: [equipmentIssues.bookingId],
  }),
}));

export const equipmentIssuesRelations = relations(equipmentIssues, ({ one }) => ({
  booking: one(bookings, {
    fields: [equipmentIssues.bookingId],
    references: [bookings.id],
  }),
  returnRecord: one(equipmentReturns, {
    fields: [equipmentIssues.id],
    references: [equipmentReturns.issueId],
  }),
}));
