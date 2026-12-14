import {
  bigserial,
  boolean,
  date,
  doublePrecision,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const genderEnum = pgEnum('gender_type', ['LAKI_LAKI', 'PEREMPUAN']);

export const preferredGenderEnum = pgEnum('preferred_gender_type', [
  'LAKI_LAKI',
  'PEREMPUAN',
  'SEMUA',
]);

export const accountStatusEnum = pgEnum('account_status_type', [
  'AKTIF',
  'DIBEKUKAN',
  'DIBLOKIR',
]);

export const swipeActionEnum = pgEnum('swipe_action_type', [
  'LIKE',
  'PASS',
  'LIKE_DENGAN_PESAN',
]);

export const matchStatusEnum = pgEnum('match_status_type', [
  'AKTIF',
  'DIBATALKAN_UNMATCH',
]);

export const reportReasonEnum = pgEnum('report_reason_type', [
  'FOTO_PALSU',
  'SPAM_IKLAN',
  'DI_BAWAH_UMUR',
  'PELECEHAN',
]);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  usernameOrContact: text('username_or_contact').notNull(),
  displayName: text('display_name').notNull(),
  birthDate: date('birth_date'),
  gender: genderEnum('gender'),
  preferredGender: preferredGenderEnum('preferred_gender')
    .notNull()
    .default('SEMUA'),
  preferredAgeMin: integer('preferred_age_min').notNull().default(18),
  preferredAgeMax: integer('preferred_age_max').notNull().default(50),
  bio: text('bio'),
  photoUrl: text('photo_url'),
  cityName: text('city_name'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  locationUpdatedAt: timestamp('location_updated_at'),
  accountStatus: accountStatusEnum('account_status')
    .notNull()
    .default('AKTIF'),
  profileCompleted: boolean('profile_completed').notNull().default(false),
  lastActiveAt: timestamp('last_active_at').defaultNow().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const swipes = pgTable(
  'swipes',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetId: uuid('target_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: swipeActionEnum('action').notNull(),
    openingMessage: text('opening_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('swipes_sender_target_unique').on(
      table.senderId,
      table.targetId
    ),
  ]
);

export const matches = pgTable('matches', {
  id: uuid('id').defaultRandom().primaryKey(),
  user1Id: uuid('user_1_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  user2Id: uuid('user_2_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  status: matchStatusEnum('status_match').notNull().default('AKTIF'),
  matchedAt: timestamp('matched_at').defaultNow().notNull(),
});

export const messages = pgTable('messages', {
  id: uuid('id').defaultRandom().primaryKey(),
  matchId: uuid('match_id')
    .notNull()
    .references(() => matches.id, { onDelete: 'cascade' }),
  senderId: uuid('sender_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  text: text('text').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reports = pgTable('reports', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  reporterId: uuid('reporter_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  reportedId: uuid('reported_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  reason: reportReasonEnum('reason').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
