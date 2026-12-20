import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export interface ContributingFactor {
  feature: string;
  label: string;
  value: string;
  impact: number;
  direction: 'increases' | 'reduces';
  description: string;
}

export interface VisionAnalysisResult {
  observedCategory: string;
  observedSeverity: 'low' | 'moderate' | 'high' | 'critical';
  indicators: string[];
  summary: string;
  confidenceNote: string;
  verifiedByInspector: boolean;
  analyzedAt: string;
}

export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  departmentName: text('department_name').notNull().unique(),
  location: text('location').notNull(),
  jurisdictionCode: text('jurisdiction_code').notNull().default('PWD-STATE'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable(
  'users',
  {
    id: serial('id').primaryKey(),
    uid: text('uid').notNull().unique(),
    fullName: text('full_name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    departmentId: integer('department_id').references(() => departments.id, {
      onDelete: 'set null',
    }),
    designation: text('designation').notNull().default('Infrastructure Officer'),
    role: text('role').notNull().default('inspector'), // super_admin | engineer | inspector | analyst
    profileImage: text('profile_image'),
    status: text('status').notNull().default('active'), // active | pending | deactivated
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_users_email').on(table.email),
    index('idx_users_role').on(table.role),
  ],
);

export const registrationRequests = pgTable('registration_requests', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull().unique(),
  departmentName: text('department_name').notNull(),
  designation: text('designation').notNull(),
  requestedRole: text('requested_role').notNull().default('inspector'),
  status: text('status').notNull().default('pending'), // pending | approved | rejected
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const infrastructureAssets = pgTable(
  'infrastructure_assets',
  {
    id: serial('id').primaryKey(),
    assetCode: text('asset_code').notNull().unique(),
    assetName: text('asset_name').notNull(),
    assetType: text('asset_type').notNull(), // road | bridge | culvert
    subCategory: text('sub_category').notNull().default('Standard Corridor'),
    district: text('district').notNull(),
    location: text('location').notNull(),
    latitude: doublePrecision('latitude').notNull(),
    longitude: doublePrecision('longitude').notNull(),
    isDemoLocation: boolean('is_demo_location').notNull().default(true),
    constructionYear: integer('construction_year').notNull(),
    lastInspectionDate: text('last_inspection_date'),
    lastMaintenanceDate: text('last_maintenance_date'),
    currentCondition: text('current_condition').notNull().default('fair'), // excellent | good | fair | poor | critical
    trafficExposure: text('traffic_exposure').notNull().default('moderate'), // low | moderate | high | severe
    estimatedDailyUsage: integer('estimated_daily_usage').notNull().default(4500),
    importanceScore: integer('importance_score').notNull().default(7), // 1-10 strategic priority
    description: text('description').notNull().default(''),
    imageUrls: jsonb('image_urls').$type<string[]>().notNull().default([]),
    createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_assets_type').on(table.assetType),
    index('idx_assets_district').on(table.district),
    index('idx_assets_coords').on(table.latitude, table.longitude),
  ],
);

export const inspections = pgTable(
  'inspections',
  {
    id: serial('id').primaryKey(),
    assetId: integer('asset_id')
      .references(() => infrastructureAssets.id, { onDelete: 'cascade' })
      .notNull(),
    inspectorId: integer('inspector_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    inspectorName: text('inspector_name').notNull(),
    inspectionDate: text('inspection_date').notNull(),
    inspectionType: text('inspection_type').notNull().default('routine'), // routine | emergency | post_monsoon | structural_audit
    damageCategory: text('damage_category').notNull(),
    severity: text('severity').notNull().default('moderate'), // low | moderate | high | critical
    description: text('description').notNull(),
    imageUrls: jsonb('image_urls').$type<string[]>().notNull().default([]),
    locationNotes: text('location_notes').notNull().default(''),
    recommendedAction: text('recommended_action').notNull().default('Routine monitoring'),
    aiVisionAnalysis: jsonb('ai_vision_analysis').$type<VisionAnalysisResult | null>(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_inspections_asset').on(table.assetId),
    index('idx_inspections_date').on(table.inspectionDate),
  ],
);

export const environmentalRecords = pgTable(
  'environmental_records',
  {
    id: serial('id').primaryKey(),
    assetId: integer('asset_id')
      .references(() => infrastructureAssets.id, { onDelete: 'cascade' })
      .notNull(),
    rainfall: doublePrecision('rainfall').notNull(), // mm
    rainfallIntensity: text('rainfall_intensity').notNull().default('moderate'), // light | moderate | heavy | extreme
    temperature: doublePrecision('temperature').notNull(), // Celsius
    floodExposureIndex: doublePrecision('flood_exposure_index').notNull().default(0.25), // 0-1
    observationDate: text('observation_date').notNull(),
    dataSource: text('data_source').notNull().default('IMD Regional Dataset (Demo)'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_env_asset').on(table.assetId)],
);

export const trafficRecords = pgTable(
  'traffic_records',
  {
    id: serial('id').primaryKey(),
    assetId: integer('asset_id')
      .references(() => infrastructureAssets.id, { onDelete: 'cascade' })
      .notNull(),
    averageDailyTraffic: integer('average_daily_traffic').notNull(),
    heavyVehiclePercentage: doublePrecision('heavy_vehicle_percentage').notNull(),
    trafficIntensity: text('traffic_intensity').notNull().default('moderate'),
    recordedAt: text('recorded_at').notNull(),
    dataSource: text('data_source').notNull().default('State Highway Census (Demo)'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_traffic_asset').on(table.assetId)],
);

export const riskAssessments = pgTable(
  'risk_assessments',
  {
    id: serial('id').primaryKey(),
    assetId: integer('asset_id')
      .references(() => infrastructureAssets.id, { onDelete: 'cascade' })
      .notNull(),
    riskScore: doublePrecision('risk_score').notNull(),
    riskCategory: text('risk_category').notNull(), // low | moderate | high | critical
    rfScore: doublePrecision('rf_score').notNull().default(0),
    gbdtScore: doublePrecision('gbdt_score').notNull().default(0),
    baselineScore: doublePrecision('baseline_score').notNull().default(0),
    modelVersion: text('model_version').notNull(),
    datasetSource: text('dataset_source').notNull(),
    isSyntheticTrained: boolean('is_synthetic_trained').notNull().default(true),
    recommendedUrgency: text('recommended_urgency').notNull(),
    explanation: text('explanation').notNull(),
    contributingFactors: jsonb('contributing_factors')
      .$type<ContributingFactor[]>()
      .notNull()
      .default([]),
    assessedAt: timestamp('assessed_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_risk_asset').on(table.assetId),
    index('idx_risk_score').on(table.riskScore),
  ],
);

export const maintenanceTasks = pgTable(
  'maintenance_tasks',
  {
    id: serial('id').primaryKey(),
    assetId: integer('asset_id')
      .references(() => infrastructureAssets.id, { onDelete: 'cascade' })
      .notNull(),
    assignedUserId: integer('assigned_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    assignedTeam: text('assigned_team').notNull().default('District Structural Unit'),
    priority: text('priority').notNull().default('medium'), // low | medium | high | urgent
    recommendedAction: text('recommended_action').notNull(),
    reason: text('reason').notNull().default(''),
    estimatedCost: doublePrecision('estimated_cost').notNull().default(0),
    status: text('status').notNull().default('pending'), // pending | assigned | in_progress | completed | verified
    startDate: text('start_date'),
    dueDate: text('due_date').notNull(),
    completionDate: text('completion_date'),
    repairImageUrls: jsonb('repair_image_urls').$type<string[]>().notNull().default([]),
    completionNotes: text('completion_notes').notNull().default(''),
    reviewedByEngineer: boolean('reviewed_by_engineer').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_maint_asset').on(table.assetId),
    index('idx_maint_status').on(table.status),
  ],
);

export const notifications = pgTable(
  'notifications',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'cascade' }),
    targetRole: text('target_role'), // null for all or specific role
    title: text('title').notNull(),
    message: text('message').notNull(),
    severity: text('severity').notNull().default('info'), // info | warning | critical
    entityType: text('entity_type'),
    entityId: integer('entity_id'),
    readStatus: boolean('read_status').notNull().default(false),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_notif_user').on(table.userId)],
);

export const activityLogs = pgTable(
  'activity_logs',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    userEmail: text('user_email').notNull().default('system'),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id').notNull().default(''),
    details: text('details').notNull().default(''),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_logs_created').on(table.createdAt)],
);

export const departmentsRelations = relations(departments, ({ many }) => ({
  users: many(users),
}));

export const usersRelations = relations(users, ({ one, many }) => ({
  department: one(departments, {
    fields: [users.departmentId],
    references: [departments.id],
  }),
  inspections: many(inspections),
  maintenanceTasks: many(maintenanceTasks),
}));

export const infrastructureAssetsRelations = relations(
  infrastructureAssets,
  ({ many }) => ({
    inspections: many(inspections),
    environmentalRecords: many(environmentalRecords),
    trafficRecords: many(trafficRecords),
    riskAssessments: many(riskAssessments),
    maintenanceTasks: many(maintenanceTasks),
  }),
);
