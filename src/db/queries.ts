import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  departments,
  environmentalRecords,
  infrastructureAssets,
  inspections,
  maintenanceTasks,
  notifications,
  registrationRequests,
  riskAssessments,
  trafficRecords,
  users,
} from './schema.ts';
import { predictAssetRisk } from '../ml/riskEngine.ts';

export async function getOrCreateUser(params: {
  uid: string;
  email: string;
  fullName?: string;
  profileImage?: string | null;
}) {
  try {
    const existing = await db
      .select()
      .from(users)
      .where(eq(users.uid, params.uid))
      .limit(1);

    if (existing.length > 0) {
      const updated = await db
        .update(users)
        .set({
          email: params.email || existing[0].email,
          profileImage: params.profileImage ?? existing[0].profileImage,
        })
        .where(eq(users.uid, params.uid))
        .returning();
      return updated[0];
    }

    // Determine initial role & department from registration request or first-user admin check
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);

    const allDepts = await db.select().from(departments).limit(1);
    let deptId: number | null = allDepts[0]?.id ?? null;
    let role = 'inspector';
    let designation = 'Field Infrastructure Inspector';
    let status = 'active';
    let fullName = params.fullName || params.email.split('@')[0] || 'Officer';

    // Check matching registration request by email
    const reqRows = await db
      .select()
      .from(registrationRequests)
      .where(eq(registrationRequests.email, params.email.toLowerCase()))
      .limit(1);

    if (reqRows.length > 0) {
      const req = reqRows[0];
      fullName = req.fullName;
      designation = req.designation;
      role = req.requestedRole;
      status = req.status === 'rejected' ? 'deactivated' : 'active';
      const matchingDept = await db
        .select()
        .from(departments)
        .where(eq(departments.departmentName, req.departmentName))
        .limit(1);
      if (matchingDept.length > 0) {
        deptId = matchingDept[0].id;
      }
    }

    // Bootstrap first account or configured BOOTSTRAP_ADMIN_EMAIL as Super Admin
    const bootstrapEmail =
      process.env.BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase() || '';
    if (
      count === 0 ||
      (bootstrapEmail && params.email.toLowerCase() === bootstrapEmail)
    ) {
      role = 'super_admin';
      designation = 'Chief Infrastructure Director';
      status = 'active';
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: params.uid,
        email: params.email,
        fullName,
        departmentId: deptId,
        designation,
        role,
        profileImage: params.profileImage ?? null,
        status,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email: params.email },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Failed to synchronize user account.', { cause: error });
  }
}

export async function logActivity(params: {
  userId?: number | null;
  userEmail: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: string;
}) {
  try {
    await db.insert(activityLogs).values({
      userId: params.userId ?? null,
      userEmail: params.userEmail,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId !== undefined ? String(params.entityId) : '',
      details: params.details ?? '',
    });
  } catch (error) {
    console.error('Failed to write activity log:', error);
  }
}

export async function createNotification(params: {
  userId?: number | null;
  targetRole?: string | null;
  title: string;
  message: string;
  severity?: 'info' | 'warning' | 'critical';
  entityType?: string;
  entityId?: number;
}) {
  try {
    await db.insert(notifications).values({
      userId: params.userId ?? null,
      targetRole: params.targetRole ?? null,
      title: params.title,
      message: params.message,
      severity: params.severity ?? 'info',
      entityType: params.entityType ?? null,
      entityId: params.entityId ?? null,
    });
  } catch (error) {
    console.error('Failed to create notification:', error);
  }
}

export async function recalculateRiskForAsset(assetId: number) {
  try {
    const assetRows = await db
      .select()
      .from(infrastructureAssets)
      .where(eq(infrastructureAssets.id, assetId))
      .limit(1);

    if (assetRows.length === 0) return null;
    const asset = assetRows[0];

    const assetInspections = await db
      .select()
      .from(inspections)
      .where(eq(inspections.assetId, assetId))
      .orderBy(desc(inspections.inspectionDate));

    const assetEnv = await db
      .select()
      .from(environmentalRecords)
      .where(eq(environmentalRecords.assetId, assetId))
      .orderBy(desc(environmentalRecords.observationDate));

    const assetTraffic = await db
      .select()
      .from(trafficRecords)
      .where(eq(trafficRecords.assetId, assetId))
      .orderBy(desc(trafficRecords.recordedAt));

    const prediction = predictAssetRisk({
      assetType: asset.assetType as 'road' | 'bridge' | 'culvert',
      constructionYear: asset.constructionYear,
      currentCondition: asset.currentCondition as
        | 'excellent'
        | 'good'
        | 'fair'
        | 'poor'
        | 'critical',
      trafficExposure: asset.trafficExposure as
        | 'low'
        | 'moderate'
        | 'high'
        | 'severe',
      estimatedDailyUsage: asset.estimatedDailyUsage,
      lastMaintenanceDate: asset.lastMaintenanceDate,
      lastInspectionDate: asset.lastInspectionDate,
      importanceScore: asset.importanceScore,
      inspections: assetInspections.map((i) => ({
        severity: i.severity,
        inspectionDate: i.inspectionDate,
        damageCategory: i.damageCategory,
      })),
      environmentalRecords: assetEnv.map((e) => ({
        rainfall: e.rainfall,
        temperature: e.temperature,
        floodExposureIndex: e.floodExposureIndex,
        observationDate: e.observationDate,
      })),
      trafficRecords: assetTraffic.map((t) => ({
        averageDailyTraffic: t.averageDailyTraffic,
        heavyVehiclePercentage: t.heavyVehiclePercentage,
      })),
    });

    const [saved] = await db
      .insert(riskAssessments)
      .values({
        assetId,
        riskScore: prediction.riskScore,
        riskCategory: prediction.riskCategory,
        rfScore: prediction.rfScore,
        gbdtScore: prediction.gbdtScore,
        baselineScore: prediction.baselineScore,
        modelVersion: prediction.modelVersion,
        datasetSource: prediction.datasetSource,
        isSyntheticTrained: prediction.isSyntheticTrained,
        recommendedUrgency: prediction.recommendedUrgency,
        explanation: prediction.explanation,
        contributingFactors: prediction.contributingFactors,
      })
      .returning();

    if (prediction.riskCategory === 'critical') {
      await createNotification({
        targetRole: 'engineer',
        title: `Critical Deterioration Risk: ${asset.assetCode}`,
        message: `${asset.assetName} (${asset.district}) scored ${prediction.riskScore}/100. Urgent engineering review recommended.`,
        severity: 'critical',
        entityType: 'asset',
        entityId: asset.id,
      });
    }

    return { assessment: saved, prediction };
  } catch (error) {
    console.error('Risk recalculation failed:', error);
    throw new Error('Failed to recalculate infrastructure risk score.', {
      cause: error,
    });
  }
}
