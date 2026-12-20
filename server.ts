import 'dotenv/config';
import express, { type NextFunction, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { desc, eq, inArray, sql } from 'drizzle-orm';

import { db } from './src/db/index.ts';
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
} from './src/db/schema.ts';
import {
  createNotification,
  getOrCreateUser,
  logActivity,
  recalculateRiskForAsset,
} from './src/db/queries.ts';
import { ensureInitialSeed } from './src/db/seed.ts';
import {
  requireAuth,
  type AuthRequest,
  type UserRole,
} from './src/middleware/auth.ts';
import { getRiskEngine, simulateCustomRisk } from './src/ml/riskEngine.ts';
import { analyzeInspectionPhoto } from './src/services/geminiVision.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const UPLOAD_DIR = path.resolve(__dirname, 'uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function validateEnvironment(): void {
  const hasDatabaseUrl = Boolean(process.env.DATABASE_URL?.trim());
  const hasSqlParts = Boolean(
    process.env.SQL_HOST?.trim() && process.env.SQL_DB_NAME?.trim(),
  );
  if (!hasDatabaseUrl && !hasSqlParts) {
    console.warn(
      '[Startup Warning] Database connection variables (DATABASE_URL or SQL_HOST/SQL_DB_NAME) are not configured. Database-backed endpoints will fail until configured.',
    );
  }
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.warn(
      '[Startup Warning] GEMINI_API_KEY is not set. AI inspection photo screening will be unavailable (manual inspections remain active).',
    );
  }
}

const VALID_ROLES: UserRole[] = [
  'super_admin',
  'engineer',
  'inspector',
  'analyst',
];

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '15mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self)',
  );
  if (process.env.NODE_ENV === 'production') {
    res.setHeader(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains',
    );
  }
  next();
});

// Safe CORS policy (allows same-origin and explicitly configured APP_URL / CORS_ORIGIN)
const allowedOrigins = new Set(
  [process.env.APP_URL, ...(process.env.CORS_ORIGIN || '').split(',')]
    .map((v) => v?.trim().replace(/\/+$/, ''))
    .filter((v): v is string => Boolean(v)),
);

app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const host = req.headers.host;
    const isSameHost =
      host &&
      (origin === `http://${host}` || origin === `https://${host}`);
    if (isSameHost || allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader(
        'Access-Control-Allow-Methods',
        'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      );
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Preview-Role',
      );
    } else if (req.path.startsWith('/api/')) {
      res.status(403).json({ error: 'CORS policy: Origin not allowed' });
      return;
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Lightweight in-memory rate limiter for public and resource-intensive endpoints
function createRateLimiter(windowMs: number, maxRequests: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    const now = Date.now();
    const key = req.ip || 'unknown';
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 5000) {
        for (const [k, v] of hits.entries()) {
          if (v.resetAt <= now) hits.delete(k);
        }
      }
      next();
      return;
    }
    entry.count += 1;
    if (entry.count > maxRequests) {
      res.status(429).json({
        error: 'Too many requests. Please wait a moment and try again.',
      });
      return;
    }
    next();
  };
}

const publicFormLimiter = createRateLimiter(15 * 60 * 1000, 15);
const uploadLimiter = createRateLimiter(15 * 60 * 1000, 40);
const aiVisionLimiter = createRateLimiter(15 * 60 * 1000, 20);

function isValidImageBuffer(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

// Attach DB user & resolve effective role (allows Super Admin role preview for demonstration)
const attachDbUser = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    await ensureInitialSeed();
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const dbUser = await getOrCreateUser({
      uid: req.user.uid,
      email: req.user.email ?? '',
      fullName: req.user.name,
      profileImage: req.user.picture ?? null,
    });

    if (dbUser.status === 'deactivated') {
      res.status(403).json({
        error: 'Account deactivated. Contact your department Super Admin.',
      });
      return;
    }

    const previewHeader = req.headers['x-preview-role'];
    let effectiveRole = dbUser.role;
    if (
      dbUser.role === 'super_admin' &&
      typeof previewHeader === 'string' &&
      VALID_ROLES.includes(previewHeader as UserRole)
    ) {
      effectiveRole = previewHeader;
    }

    req.dbUser = { ...dbUser, role: effectiveRole };
    (req as AuthRequest & { actualRole?: string }).actualRole = dbUser.role;
    next();
  } catch (error) {
    console.error('attachDbUser error:', error);
    res.status(500).json({ error: 'Failed to load user profile' });
  }
};

const requireRole =
  (allowed: UserRole[]) =>
  (req: AuthRequest, res: Response, next: NextFunction): void => {
    const role = req.dbUser?.role as UserRole | undefined;
    if (!role || !allowed.includes(role)) {
      res.status(403).json({
        error: `Access denied. Required role: ${allowed.join(' or ')}.`,
      });
      return;
    }
    next();
  };

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'InfraWatch API' });
});

// Public non-PII overview for Landing Page analytics preview
app.get('/api/public/overview', async (_req, res) => {
  try {
    await ensureInitialSeed();
    const assets = await db.select().from(infrastructureAssets);
    const latestRisks = await db
      .select()
      .from(riskAssessments)
      .orderBy(desc(riskAssessments.assessedAt));

    const riskByAsset = new Map<number, (typeof latestRisks)[0]>();
    for (const r of latestRisks) {
      if (!riskByAsset.has(r.assetId)) riskByAsset.set(r.assetId, r);
    }

    let critical = 0;
    let high = 0;
    let moderate = 0;
    let low = 0;
    let roads = 0;
    let bridges = 0;
    let culverts = 0;

    for (const a of assets) {
      if (a.assetType === 'road') roads++;
      if (a.assetType === 'bridge') bridges++;
      if (a.assetType === 'culvert') culverts++;
      const r = riskByAsset.get(a.id);
      if (r?.riskCategory === 'critical') critical++;
      else if (r?.riskCategory === 'high') high++;
      else if (r?.riskCategory === 'moderate') moderate++;
      else low++;
    }

    const [{ inspectionCount }] = await db
      .select({ inspectionCount: sql<number>`count(*)::int` })
      .from(inspections);

    res.json({
      totalAssets: assets.length,
      inspectionCount,
      riskDistribution: { critical, high, moderate, low },
      categoryDistribution: { roads, bridges, culverts },
      modelMetrics: getRiskEngine().metrics,
    });
  } catch (error) {
    console.error('Public overview error:', error);
    res.status(500).json({ error: 'Unable to load platform overview' });
  }
});

// Public departments list for registration form
app.get('/api/departments', async (_req, res) => {
  try {
    await ensureInitialSeed();
    const rows = await db
      .select()
      .from(departments)
      .orderBy(departments.departmentName);
    res.json({ departments: rows });
  } catch (error) {
    console.error('Departments fetch error:', error);
    res.status(500).json({ error: 'Failed to load departments' });
  }
});

// Public registration request endpoint
app.post('/api/auth/register-request', publicFormLimiter, async (req, res) => {
  try {
    await ensureInitialSeed();
    const { fullName, email, departmentName, designation, requestedRole, notes } =
      req.body ?? {};
    if (
      typeof fullName !== 'string' ||
      fullName.trim().length < 2 ||
      typeof email !== 'string' ||
      !email.includes('@') ||
      typeof departmentName !== 'string' ||
      typeof designation !== 'string'
    ) {
      res.status(400).json({ error: 'Please complete all required fields.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existingReq = await db
      .select()
      .from(registrationRequests)
      .where(eq(registrationRequests.email, normalizedEmail))
      .limit(1);

    if (
      existingReq.length > 0 &&
      (existingReq[0].status === 'approved' ||
        existingReq[0].status === 'rejected')
    ) {
      res.status(409).json({
        error:
          'A registration request for this email has already been reviewed. Contact your Super Admin.',
      });
      return;
    }

    const cleanRole = VALID_ROLES.includes(requestedRole)
      ? requestedRole === 'super_admin'
        ? 'engineer'
        : requestedRole
      : 'inspector';

    const [created] = await db
      .insert(registrationRequests)
      .values({
        fullName: fullName.trim(),
        email: normalizedEmail,
        departmentName: departmentName.trim(),
        designation: designation.trim(),
        requestedRole: cleanRole,
        status: 'pending',
        notes: typeof notes === 'string' ? notes.trim() : '',
      })
      .onConflictDoUpdate({
        target: registrationRequests.email,
        set: {
          fullName: fullName.trim(),
          departmentName: departmentName.trim(),
          designation: designation.trim(),
          requestedRole: cleanRole,
          status: 'pending',
        },
      })
      .returning();

    await createNotification({
      targetRole: 'super_admin',
      title: 'New Officer Registration Request',
      message: `${fullName.trim()} (${designation.trim()}) requested ${cleanRole.replace('_', ' ')} access.`,
      severity: 'info',
      entityType: 'registration',
      entityId: created.id,
    });

    res.status(201).json({ request: created });
  } catch (error) {
    console.error('Registration request error:', error);
    res.status(500).json({ error: 'Failed to submit registration request.' });
  }
});

// Secure Upload & Download Endpoints (path-confined UUIDs + magic-byte validation)
app.post('/api/uploads', uploadLimiter, requireAuth, attachDbUser, async (req: AuthRequest, res) => {
  try {
    const { mimeType, dataUrl } = req.body ?? {};
    const mimeToExt: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
    };

    if (
      typeof mimeType !== 'string' ||
      !mimeToExt[mimeType] ||
      typeof dataUrl !== 'string'
    ) {
      res
        .status(400)
        .json({ error: 'Only JPEG, PNG, and WebP images are permitted.' });
      return;
    }

    const base64Part = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
    const buffer = Buffer.from(base64Part, 'base64');
    if (buffer.length === 0 || buffer.length > 6 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be non-empty and under 6 MB.' });
      return;
    }

    if (!isValidImageBuffer(buffer, mimeType)) {
      res.status(400).json({
        error: 'Uploaded file content does not match the declared image format.',
      });
      return;
    }

    const safeName = `${crypto.randomUUID()}.${mimeToExt[mimeType]}`;
    const resolved = path.resolve(UPLOAD_DIR, safeName);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    fs.writeFileSync(resolved, buffer);
    res.status(201).json({ url: `/api/uploads/${safeName}` });
  } catch (error) {
    console.error('Upload failed:', error);
    res.status(500).json({ error: 'Failed to store uploaded image.' });
  }
});

app.get('/api/uploads/:filename', (req, res) => {
  const filename = req.params.filename;
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(jpg|png|webp)$/.test(filename)) {
    res.status(400).json({ error: 'Invalid filename' });
    return;
  }
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(resolved);
});

// Authenticated Current User Endpoint
app.get('/api/auth/me', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const actualRole = (req as AuthRequest & { actualRole?: string }).actualRole ?? dbUser.role;

    const deptRows = dbUser.departmentId
      ? await db
          .select()
          .from(departments)
          .where(eq(departments.id, dbUser.departmentId))
          .limit(1)
      : [];

    const allNotifs = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(40);

    const unreadCount = allNotifs.filter(
      (n) =>
        !n.readStatus &&
        (n.userId === null || n.userId === dbUser.id) &&
        (n.targetRole === null ||
          n.targetRole === dbUser.role ||
          dbUser.role === 'super_admin'),
    ).length;

    res.json({
      user: dbUser,
      actualRole,
      department: deptRows[0] ?? null,
      unreadCount,
    });
  } catch (error) {
    console.error('/api/auth/me error:', error);
    res.status(500).json({ error: 'Failed to load profile' });
  }
});

// Self-Service User Profile & Settings Update
app.patch('/api/user/profile', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const b = req.body ?? {};
    const fullName =
      typeof b.fullName === 'string' && b.fullName.trim().length >= 2
        ? b.fullName.trim()
        : dbUser.fullName;
    const designation =
      typeof b.designation === 'string' && b.designation.trim().length >= 2
        ? b.designation.trim()
        : dbUser.designation;
    const phone =
      typeof b.phone === 'string' ? b.phone.trim() || null : dbUser.phone;
    const departmentId =
      b.departmentId !== undefined && b.departmentId !== null && b.departmentId !== ''
        ? Number(b.departmentId)
        : dbUser.departmentId;
    const profileImage =
      typeof b.profileImage === 'string' &&
      (b.profileImage.startsWith('/api/uploads/') ||
        b.profileImage.startsWith('/src/assets/') ||
        b.profileImage.startsWith('https://'))
        ? b.profileImage
        : dbUser.profileImage;

    const [updated] = await db
      .update(users)
      .set({
        fullName,
        designation,
        phone,
        departmentId: Number.isInteger(departmentId) ? departmentId : dbUser.departmentId,
        profileImage,
      })
      .where(eq(users.id, dbUser.id))
      .returning();

    await logActivity({
      userId: dbUser.id,
      userEmail: dbUser.email,
      action: 'UPDATE_OWN_PROFILE',
      entityType: 'users',
      entityId: dbUser.id,
      details: `Updated profile settings (${updated.fullName})`,
    });

    res.json({ user: updated });
  } catch (error) {
    console.error('Update own profile error:', error);
    res.status(500).json({ error: 'Failed to update profile settings' });
  }
});

// Helper to fetch latest risk per asset
async function getLatestRiskMap() {
  const allRisks = await db
    .select()
    .from(riskAssessments)
    .orderBy(desc(riskAssessments.assessedAt));
  const map = new Map<number, (typeof allRisks)[0]>();
  for (const r of allRisks) {
    if (!map.has(r.assetId)) map.set(r.assetId, r);
  }
  return map;
}

// Command Center Dashboard
app.get('/api/dashboard', requireAuth, attachDbUser, async (_req, res) => {
  try {
    const assets = await db.select().from(infrastructureAssets);
    const allInspections = await db
      .select()
      .from(inspections)
      .orderBy(desc(inspections.inspectionDate));
    const allEnv = await db.select().from(environmentalRecords);
    const allMaint = await db.select().from(maintenanceTasks);
    const logs = await db
      .select()
      .from(activityLogs)
      .orderBy(desc(activityLogs.createdAt))
      .limit(12);
    const riskMap = await getLatestRiskMap();

    let lowRisk = 0;
    let moderateRisk = 0;
    let highRisk = 0;
    let criticalRisk = 0;

    const categoryMap: Record<string, number> = {
      road: 0,
      bridge: 0,
      culvert: 0,
    };

    const assetMap = new Map(assets.map((a) => [a.id, a]));

    const enrichedAssets = assets.map((a) => {
      const risk = riskMap.get(a.id) ?? null;
      const cat = risk?.riskCategory ?? 'low';
      if (cat === 'critical') criticalRisk++;
      else if (cat === 'high') highRisk++;
      else if (cat === 'moderate') moderateRisk++;
      else lowRisk++;

      categoryMap[a.assetType] = (categoryMap[a.assetType] ?? 0) + 1;
      return { ...a, latestRisk: risk };
    });

    // Pending inspections: assets with no inspection in last 60 days or condition poor/critical with 0 recent inspections
    const sixtyDaysAgo = new Date(Date.now() - 60 * 86400000)
      .toISOString()
      .slice(0, 10);
    const pendingInspections = assets.filter(
      (a) => !a.lastInspectionDate || a.lastInspectionDate < sixtyDaysAgo,
    ).length;

    // Monthly Damage Trends
    const monthBuckets = new Map<
      string,
      { month: string; total: number; highCritical: number }
    >();
    for (const ins of allInspections) {
      const m = ins.inspectionDate.slice(0, 7);
      const curr = monthBuckets.get(m) ?? { month: m, total: 0, highCritical: 0 };
      curr.total++;
      if (ins.severity === 'high' || ins.severity === 'critical') {
        curr.highCritical++;
      }
      monthBuckets.set(m, curr);
    }
    const monthlyDamageTrends = Array.from(monthBuckets.values()).sort((a, b) =>
      a.month.localeCompare(b.month),
    );

    // Weather & Rainfall Exposure by District
    const weatherExposure = allEnv.map((e) => {
      const a = assetMap.get(e.assetId);
      return {
        assetCode: a?.assetCode ?? `#${e.assetId}`,
        district: a?.district ?? 'Unknown',
        rainfall: e.rainfall,
        temperature: e.temperature,
        floodExposureIndex: Math.round(e.floodExposureIndex * 100),
      };
    });

    // Maintenance Priority Overview
    const maintStatusCount: Record<string, number> = {
      pending: 0,
      assigned: 0,
      in_progress: 0,
      completed: 0,
      verified: 0,
    };
    const maintPriorityCount: Record<string, number> = {
      urgent: 0,
      high: 0,
      medium: 0,
      low: 0,
    };
    for (const t of allMaint) {
      maintStatusCount[t.status] = (maintStatusCount[t.status] ?? 0) + 1;
      maintPriorityCount[t.priority] = (maintPriorityCount[t.priority] ?? 0) + 1;
    }

    const recentlyInspected = allInspections.slice(0, 6).map((ins) => {
      const a = assetMap.get(ins.assetId);
      return {
        id: ins.id,
        assetId: ins.assetId,
        assetCode: a?.assetCode ?? '',
        assetName: a?.assetName ?? 'Asset',
        assetType: a?.assetType ?? 'road',
        district: a?.district ?? '',
        inspectionDate: ins.inspectionDate,
        damageCategory: ins.damageCategory,
        severity: ins.severity,
        inspectorName: ins.inspectorName,
      };
    });

    const highestRiskAssets = [...enrichedAssets]
      .sort(
        (a, b) =>
          (b.latestRisk?.riskScore ?? 0) - (a.latestRisk?.riskScore ?? 0),
      )
      .slice(0, 6);

    const averageRiskScore =
      enrichedAssets.length > 0
        ? Number(
            (
              enrichedAssets.reduce(
                (acc, a) => acc + (a.latestRisk?.riskScore ?? 0),
                0,
              ) / enrichedAssets.length
            ).toFixed(1),
          )
        : 0;

    res.json({
      overview: {
        totalAssets: assets.length,
        lowRisk,
        moderateRisk,
        highRisk,
        criticalRisk,
        pendingInspections,
        averageRiskScore,
      },
      riskDistribution: [
        { name: 'Low Risk', key: 'low', value: lowRisk, color: '#16A34A' },
        {
          name: 'Moderate Risk',
          key: 'moderate',
          value: moderateRisk,
          color: '#D97706',
        },
        { name: 'High Risk', key: 'high', value: highRisk, color: '#EA580C' },
        {
          name: 'Critical Risk',
          key: 'critical',
          value: criticalRisk,
          color: '#DC2626',
        },
      ],
      categoryDistribution: [
        { name: 'Roads', key: 'road', value: categoryMap.road ?? 0 },
        { name: 'Bridges', key: 'bridge', value: categoryMap.bridge ?? 0 },
        { name: 'Culverts', key: 'culvert', value: categoryMap.culvert ?? 0 },
      ],
      monthlyDamageTrends,
      weatherExposure,
      maintenanceOverview: {
        byStatus: Object.entries(maintStatusCount).map(([status, count]) => ({
          status,
          count,
        })),
        byPriority: Object.entries(maintPriorityCount).map(
          ([priority, count]) => ({ priority, count }),
        ),
      },
      recentlyInspected,
      highestRiskAssets,
      recentActivities: logs,
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ error: 'Failed to load dashboard telemetry' });
  }
});

// Infrastructure Assets Registry CRUD
app.get('/api/assets', requireAuth, attachDbUser, async (req, res) => {
  try {
    const search = String(req.query.search ?? '').toLowerCase().trim();
    const assetType = String(req.query.assetType ?? 'all').toLowerCase();
    const district = String(req.query.district ?? 'all').toLowerCase();
    const riskCategory = String(req.query.riskCategory ?? 'all').toLowerCase();
    const sortBy = String(req.query.sortBy ?? 'risk_desc');

    const assets = await db.select().from(infrastructureAssets);
    const riskMap = await getLatestRiskMap();
    const allInspections = await db.select().from(inspections);
    const allMaint = await db.select().from(maintenanceTasks);

    const insCountMap = new Map<number, number>();
    for (const i of allInspections) {
      insCountMap.set(i.assetId, (insCountMap.get(i.assetId) ?? 0) + 1);
    }

    const openMaintMap = new Map<number, number>();
    for (const m of allMaint) {
      if (m.status !== 'completed' && m.status !== 'verified') {
        openMaintMap.set(m.assetId, (openMaintMap.get(m.assetId) ?? 0) + 1);
      }
    }

    let enriched = assets.map((a) => ({
      ...a,
      latestRisk: riskMap.get(a.id) ?? null,
      inspectionCount: insCountMap.get(a.id) ?? 0,
      openMaintenanceCount: openMaintMap.get(a.id) ?? 0,
    }));

    if (search) {
      enriched = enriched.filter(
        (a) =>
          a.assetName.toLowerCase().includes(search) ||
          a.assetCode.toLowerCase().includes(search) ||
          a.district.toLowerCase().includes(search) ||
          a.location.toLowerCase().includes(search),
      );
    }
    if (assetType !== 'all') {
      enriched = enriched.filter((a) => a.assetType === assetType);
    }
    if (district !== 'all') {
      enriched = enriched.filter((a) => a.district.toLowerCase() === district);
    }
    if (riskCategory !== 'all') {
      enriched = enriched.filter(
        (a) => (a.latestRisk?.riskCategory ?? 'low') === riskCategory,
      );
    }

    enriched.sort((a, b) => {
      if (sortBy === 'risk_desc') {
        return (b.latestRisk?.riskScore ?? 0) - (a.latestRisk?.riskScore ?? 0);
      }
      if (sortBy === 'risk_asc') {
        return (a.latestRisk?.riskScore ?? 0) - (b.latestRisk?.riskScore ?? 0);
      }
      if (sortBy === 'year_asc') {
        return a.constructionYear - b.constructionYear;
      }
      if (sortBy === 'name_asc') {
        return a.assetName.localeCompare(b.assetName);
      }
      return b.id - a.id;
    });

    const districts = Array.from(new Set(assets.map((a) => a.district))).sort();
    res.json({ assets: enriched, districts });
  } catch (error) {
    console.error('Assets list error:', error);
    res.status(500).json({ error: 'Failed to load infrastructure registry' });
  }
});

app.get('/api/assets/:id', requireAuth, attachDbUser, async (req, res) => {
  try {
    const assetId = Number(req.params.id);
    if (!Number.isInteger(assetId) || assetId <= 0) {
      res.status(400).json({ error: 'Invalid asset ID' });
      return;
    }

    const assetRows = await db
      .select()
      .from(infrastructureAssets)
      .where(eq(infrastructureAssets.id, assetId))
      .limit(1);

    if (assetRows.length === 0) {
      res.status(404).json({ error: 'Infrastructure asset not found' });
      return;
    }

    const [assetInspections, assetEnv, assetTraffic, assetRisks, assetMaint] =
      await Promise.all([
        db
          .select()
          .from(inspections)
          .where(eq(inspections.assetId, assetId))
          .orderBy(desc(inspections.inspectionDate)),
        db
          .select()
          .from(environmentalRecords)
          .where(eq(environmentalRecords.assetId, assetId))
          .orderBy(desc(environmentalRecords.observationDate)),
        db
          .select()
          .from(trafficRecords)
          .where(eq(trafficRecords.assetId, assetId))
          .orderBy(desc(trafficRecords.recordedAt)),
        db
          .select()
          .from(riskAssessments)
          .where(eq(riskAssessments.assetId, assetId))
          .orderBy(desc(riskAssessments.assessedAt)),
        db
          .select()
          .from(maintenanceTasks)
          .where(eq(maintenanceTasks.assetId, assetId))
          .orderBy(desc(maintenanceTasks.createdAt)),
      ]);

    res.json({
      asset: assetRows[0],
      inspections: assetInspections,
      environmentalRecords: assetEnv,
      trafficRecords: assetTraffic,
      riskAssessments: assetRisks,
      maintenanceTasks: assetMaint,
    });
  } catch (error) {
    console.error('Asset detail error:', error);
    res.status(500).json({ error: 'Failed to fetch asset details' });
  }
});

app.post(
  '/api/assets',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer']),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      if (!b.assetCode || !b.assetName || !b.assetType || !b.district || !b.location) {
        res.status(400).json({ error: 'Missing required asset fields.' });
        return;
      }

      const [created] = await db
        .insert(infrastructureAssets)
        .values({
          assetCode: String(b.assetCode).trim().toUpperCase(),
          assetName: String(b.assetName).trim(),
          assetType: String(b.assetType),
          subCategory: String(b.subCategory || 'Standard Corridor'),
          district: String(b.district).trim(),
          location: String(b.location).trim(),
          latitude: Number(b.latitude ?? 13.0827),
          longitude: Number(b.longitude ?? 80.2707),
          isDemoLocation: Boolean(b.isDemoLocation ?? false),
          constructionYear: Number(b.constructionYear ?? 2010),
          lastInspectionDate: b.lastInspectionDate || null,
          lastMaintenanceDate: b.lastMaintenanceDate || null,
          currentCondition: String(b.currentCondition || 'fair'),
          trafficExposure: String(b.trafficExposure || 'moderate'),
          estimatedDailyUsage: Number(b.estimatedDailyUsage ?? 5000),
          importanceScore: Number(b.importanceScore ?? 7),
          description: String(b.description || ''),
          imageUrls: Array.isArray(b.imageUrls) ? b.imageUrls : [],
          createdBy: req.dbUser!.id,
        })
        .returning();

      const riskResult = await recalculateRiskForAsset(created.id);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'CREATE_ASSET',
        entityType: 'infrastructure_assets',
        entityId: created.id,
        details: `Registered ${created.assetCode} (${created.assetName})`,
      });

      res.status(201).json({
        asset: created,
        latestRisk: riskResult?.assessment ?? null,
      });
    } catch (error: unknown) {
      console.error('Create asset error:', error);
      const msg =
        error instanceof Error && error.message.includes('unique')
          ? 'Asset code already exists.'
          : 'Failed to register asset.';
      res.status(400).json({ error: msg });
    }
  },
);

app.put(
  '/api/assets/:id',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer']),
  async (req: AuthRequest, res) => {
    try {
      const assetId = Number(req.params.id);
      if (!Number.isInteger(assetId) || assetId <= 0) {
        res.status(400).json({ error: 'Invalid asset ID' });
        return;
      }
      const b = req.body ?? {};
      const [updated] = await db
        .update(infrastructureAssets)
        .set({
          assetName: b.assetName,
          assetType: b.assetType,
          subCategory: b.subCategory,
          district: b.district,
          location: b.location,
          latitude: Number(b.latitude),
          longitude: Number(b.longitude),
          isDemoLocation: Boolean(b.isDemoLocation),
          constructionYear: Number(b.constructionYear),
          lastInspectionDate: b.lastInspectionDate || null,
          lastMaintenanceDate: b.lastMaintenanceDate || null,
          currentCondition: b.currentCondition,
          trafficExposure: b.trafficExposure,
          estimatedDailyUsage: Number(b.estimatedDailyUsage),
          importanceScore: Number(b.importanceScore ?? 7),
          description: b.description ?? '',
          imageUrls: Array.isArray(b.imageUrls) ? b.imageUrls : [],
          updatedAt: new Date(),
        })
        .where(eq(infrastructureAssets.id, assetId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }

      const riskResult = await recalculateRiskForAsset(updated.id);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'UPDATE_ASSET',
        entityType: 'infrastructure_assets',
        entityId: updated.id,
        details: `Updated ${updated.assetCode}`,
      });

      res.json({ asset: updated, latestRisk: riskResult?.assessment ?? null });
    } catch (error) {
      console.error('Update asset error:', error);
      res.status(500).json({ error: 'Failed to update asset' });
    }
  },
);

app.delete(
  '/api/assets/:id',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const assetId = Number(req.params.id);
      const [deleted] = await db
        .delete(infrastructureAssets)
        .where(eq(infrastructureAssets.id, assetId))
        .returning();
      if (!deleted) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'DELETE_ASSET',
        entityType: 'infrastructure_assets',
        entityId: assetId,
        details: `Removed ${deleted.assetCode} (${deleted.assetName})`,
      });
      res.json({ deletedId: assetId });
    } catch (error) {
      console.error('Delete asset error:', error);
      res.status(500).json({ error: 'Failed to delete asset' });
    }
  },
);

// Inspections & Damage Reports
app.get('/api/inspections', requireAuth, attachDbUser, async (req, res) => {
  try {
    const assetIdFilter = req.query.assetId ? Number(req.query.assetId) : null;
    const severityFilter = String(req.query.severity ?? 'all');

    const rows = await db
      .select()
      .from(inspections)
      .orderBy(desc(inspections.inspectionDate), desc(inspections.id));
    const assets = await db.select().from(infrastructureAssets);
    const assetMap = new Map(assets.map((a) => [a.id, a]));

    let result = rows.map((r) => {
      const a = assetMap.get(r.assetId);
      return {
        ...r,
        assetCode: a?.assetCode ?? '',
        assetName: a?.assetName ?? 'Asset',
        assetType: a?.assetType ?? 'road',
        district: a?.district ?? '',
      };
    });

    if (assetIdFilter) {
      result = result.filter((r) => r.assetId === assetIdFilter);
    }
    if (severityFilter !== 'all') {
      result = result.filter((r) => r.severity === severityFilter);
    }

    res.json({ inspections: result });
  } catch (error) {
    console.error('Inspections list error:', error);
    res.status(500).json({ error: 'Failed to fetch inspection reports' });
  }
});

app.post(
  '/api/inspections',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'inspector']),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const assetId = Number(b.assetId);
      if (!assetId || !b.damageCategory || !b.description) {
        res
          .status(400)
          .json({ error: 'Asset, damage category, and description are required.' });
        return;
      }

      const [asset] = await db
        .select()
        .from(infrastructureAssets)
        .where(eq(infrastructureAssets.id, assetId))
        .limit(1);

      if (!asset) {
        res.status(404).json({ error: 'Referenced infrastructure asset not found.' });
        return;
      }

      const inspectionDate =
        b.inspectionDate || new Date().toISOString().slice(0, 10);

      const [created] = await db
        .insert(inspections)
        .values({
          assetId,
          inspectorId: req.dbUser!.id,
          inspectorName: String(b.inspectorName || req.dbUser!.fullName),
          inspectionDate,
          inspectionType: String(b.inspectionType || 'routine'),
          damageCategory: String(b.damageCategory),
          severity: String(b.severity || 'moderate'),
          description: String(b.description),
          imageUrls: Array.isArray(b.imageUrls) ? b.imageUrls : [],
          locationNotes: String(b.locationNotes || ''),
          recommendedAction: String(b.recommendedAction || 'Routine monitoring'),
          aiVisionAnalysis: b.aiVisionAnalysis ?? null,
        })
        .returning();

      await db
        .update(infrastructureAssets)
        .set({
          lastInspectionDate: inspectionDate,
          updatedAt: new Date(),
        })
        .where(eq(infrastructureAssets.id, assetId));

      const riskResult = await recalculateRiskForAsset(assetId);

      await createNotification({
        targetRole: 'engineer',
        title: `New Inspection Report: ${asset.assetCode}`,
        message: `${created.damageCategory} (${created.severity}) logged by ${created.inspectorName}.`,
        severity:
          created.severity === 'critical' || created.severity === 'high'
            ? 'warning'
            : 'info',
        entityType: 'inspection',
        entityId: created.id,
      });

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'SUBMIT_INSPECTION',
        entityType: 'inspections',
        entityId: created.id,
        details: `${asset.assetCode}: ${created.damageCategory} (${created.severity})`,
      });

      res.status(201).json({
        inspection: created,
        updatedRisk: riskResult?.assessment ?? null,
      });
    } catch (error) {
      console.error('Create inspection error:', error);
      res.status(500).json({ error: 'Failed to submit inspection report' });
    }
  },
);

app.post(
  '/api/inspections/analyze-photo',
  aiVisionLimiter,
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'inspector']),
  async (req, res) => {
    try {
      const { imageDataUrl, mimeType, assetType } = req.body ?? {};
      if (typeof imageDataUrl !== 'string' || typeof mimeType !== 'string') {
        res.status(400).json({ error: 'Image payload and MIME type required.' });
        return;
      }
      if (imageDataUrl.length > 9 * 1024 * 1024) {
        res.status(400).json({ error: 'Image payload exceeds 6 MB limit.' });
        return;
      }
      const analysis = await analyzeInspectionPhoto(
        imageDataUrl,
        mimeType,
        String(assetType || 'road'),
      );
      res.json({ analysis });
    } catch (error: unknown) {
      console.error('Vision analysis error:', error);
      const isMissingKey =
        error instanceof Error &&
        error.message.includes('GEMINI_API_KEY missing');
      res.status(502).json({
        error: isMissingKey
          ? 'Computer vision service is not configured. Please log inspection observations manually.'
          : 'AI photo analysis unavailable. Please log observations manually.',
      });
    }
  },
);

// AI Risk Prediction Engine
app.get('/api/risk/overview', requireAuth, attachDbUser, async (_req, res) => {
  try {
    const assets = await db.select().from(infrastructureAssets);
    const riskMap = await getLatestRiskMap();
    const assessments = assets.map((a) => ({
      asset: a,
      assessment: riskMap.get(a.id) ?? null,
    }));
    res.json({
      modelMetrics: getRiskEngine().metrics,
      assessments,
    });
  } catch (error) {
    console.error('Risk overview error:', error);
    res.status(500).json({ error: 'Failed to load risk engine overview' });
  }
});

app.post(
  '/api/risk/predict/:assetId',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (req: AuthRequest, res) => {
    try {
      const assetId = Number(req.params.assetId);
      const result = await recalculateRiskForAsset(assetId);
      if (!result) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'RUN_RISK_PREDICTION',
        entityType: 'risk_assessments',
        entityId: result.assessment.id,
        details: `Asset #${assetId} scored ${result.prediction.riskScore}/100 (${result.prediction.riskCategory})`,
      });
      res.json(result);
    } catch (error) {
      console.error('Risk predict error:', error);
      res.status(500).json({ error: 'Failed to execute risk model' });
    }
  },
);

app.post(
  '/api/risk/predict-all',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer']),
  async (req: AuthRequest, res) => {
    try {
      const assets = await db.select().from(infrastructureAssets);
      let count = 0;
      for (const a of assets) {
        await recalculateRiskForAsset(a.id);
        count++;
      }
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'BATCH_RISK_RECALCULATION',
        entityType: 'risk_assessments',
        entityId: String(count),
        details: `Re-evaluated ML deterioration risk across ${count} infrastructure assets`,
      });
      res.json({ recalculatedCount: count });
    } catch (error) {
      console.error('Batch risk error:', error);
      res.status(500).json({ error: 'Failed to run batch prediction' });
    }
  },
);

// Interactive What-If Model Simulator across GBDT, Random Forest & Civil Baseline
app.post('/api/risk/simulate', requireAuth, attachDbUser, async (req, res) => {
  try {
    const b = req.body ?? {};
    const validTypes = ['road', 'bridge', 'culvert'] as const;
    const validConditions = ['excellent', 'good', 'fair', 'poor', 'critical'] as const;
    const validSeverities = ['low', 'moderate', 'high', 'critical'] as const;

    const assetType = validTypes.includes(b.assetType) ? b.assetType : 'bridge';
    const currentCondition = validConditions.includes(b.currentCondition)
      ? b.currentCondition
      : 'fair';
    const recentSeverity = validSeverities.includes(b.recentSeverity)
      ? b.recentSeverity
      : 'moderate';

    const prediction = simulateCustomRisk({
      assetType,
      ageYears: Math.max(0, Math.min(100, Number(b.ageYears ?? 20))),
      currentCondition,
      recentSeverity,
      dailyTraffic: Math.max(0, Math.min(150000, Number(b.dailyTraffic ?? 20000))),
      heavyVehiclePct: Math.max(0, Math.min(80, Number(b.heavyVehiclePct ?? 20))),
      rainfallMm: Math.max(0, Math.min(600, Number(b.rainfallMm ?? 150))),
      floodExposureIndex: Math.max(0, Math.min(1, Number(b.floodExposureIndex ?? 0.4))),
      yearsSinceMaintenance: Math.max(0, Math.min(40, Number(b.yearsSinceMaintenance ?? 4))),
    });

    res.json({ prediction });
  } catch (error) {
    console.error('Simulate risk error:', error);
    res.status(500).json({ error: 'Failed to run model simulation' });
  }
});

// Weather & Traffic Analysis
app.get('/api/environment/records', requireAuth, attachDbUser, async (_req, res) => {
  try {
    const [assets, weatherRows, trafficRows] = await Promise.all([
      db.select().from(infrastructureAssets),
      db
        .select()
        .from(environmentalRecords)
        .orderBy(desc(environmentalRecords.observationDate)),
      db.select().from(trafficRecords).orderBy(desc(trafficRecords.recordedAt)),
    ]);

    const assetMap = new Map(assets.map((a) => [a.id, a]));
    const assetsWithWeather = new Set(weatherRows.map((w) => w.assetId));
    const assetsWithTraffic = new Set(trafficRows.map((t) => t.assetId));

    const missingDataWarnings: Array<{
      assetId: number;
      assetCode: string;
      assetName: string;
      missing: string[];
    }> = [];

    for (const a of assets) {
      const missing: string[] = [];
      if (!assetsWithWeather.has(a.id)) missing.push('Weather/Rainfall observations');
      if (!assetsWithTraffic.has(a.id)) missing.push('Traffic census measurements');
      if (missing.length > 0) {
        missingDataWarnings.push({
          assetId: a.id,
          assetCode: a.assetCode,
          assetName: a.assetName,
          missing,
        });
      }
    }

    res.json({
      weatherRecords: weatherRows.map((w) => ({
        ...w,
        assetCode: assetMap.get(w.assetId)?.assetCode ?? '',
        assetName: assetMap.get(w.assetId)?.assetName ?? '',
        district: assetMap.get(w.assetId)?.district ?? '',
      })),
      trafficRecords: trafficRows.map((t) => ({
        ...t,
        assetCode: assetMap.get(t.assetId)?.assetCode ?? '',
        assetName: assetMap.get(t.assetId)?.assetName ?? '',
        district: assetMap.get(t.assetId)?.district ?? '',
      })),
      missingDataWarnings,
    });
  } catch (error) {
    console.error('Environment records error:', error);
    res.status(500).json({ error: 'Failed to load environmental records' });
  }
});

app.post(
  '/api/environment/weather',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const assetId = Number(b.assetId);
      if (!assetId || b.rainfall === undefined || b.temperature === undefined) {
        res.status(400).json({ error: 'Asset, rainfall, and temperature required.' });
        return;
      }

      const [created] = await db
        .insert(environmentalRecords)
        .values({
          assetId,
          rainfall: Number(b.rainfall),
          rainfallIntensity: String(b.rainfallIntensity || 'moderate'),
          temperature: Number(b.temperature),
          floodExposureIndex: Math.max(
            0,
            Math.min(1, Number(b.floodExposureIndex ?? 0.3)),
          ),
          observationDate:
            b.observationDate || new Date().toISOString().slice(0, 10),
          dataSource: String(b.dataSource || 'Manual Engineering Record'),
        })
        .returning();

      await recalculateRiskForAsset(assetId);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'ADD_WEATHER_RECORD',
        entityType: 'environmental_records',
        entityId: created.id,
        details: `Logged ${created.rainfall}mm rainfall for asset #${assetId}`,
      });

      res.status(201).json({ record: created });
    } catch (error) {
      console.error('Add weather record error:', error);
      res.status(500).json({ error: 'Failed to save weather record' });
    }
  },
);

app.post(
  '/api/environment/traffic',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const assetId = Number(b.assetId);
      if (!assetId || b.averageDailyTraffic === undefined) {
        res.status(400).json({ error: 'Asset and ADT volume required.' });
        return;
      }

      const adt = Number(b.averageDailyTraffic);
      const intensity =
        adt > 35000
          ? 'extreme'
          : adt > 20000
            ? 'high'
            : adt > 8000
              ? 'moderate'
              : 'low';

      const [created] = await db
        .insert(trafficRecords)
        .values({
          assetId,
          averageDailyTraffic: adt,
          heavyVehiclePercentage: Number(b.heavyVehiclePercentage ?? 15),
          trafficIntensity: String(b.trafficIntensity || intensity),
          recordedAt: b.recordedAt || new Date().toISOString().slice(0, 10),
          dataSource: String(b.dataSource || 'Manual Traffic Count'),
        })
        .returning();

      await recalculateRiskForAsset(assetId);
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'ADD_TRAFFIC_RECORD',
        entityType: 'traffic_records',
        entityId: created.id,
        details: `Logged ${adt} ADT for asset #${assetId}`,
      });

      res.status(201).json({ record: created });
    } catch (error) {
      console.error('Add traffic record error:', error);
      res.status(500).json({ error: 'Failed to save traffic record' });
    }
  },
);

app.post(
  '/api/environment/import-csv',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (req: AuthRequest, res) => {
    try {
      const { kind, csvText } = req.body ?? {};
      if (
        (kind !== 'weather' && kind !== 'traffic') ||
        typeof csvText !== 'string'
      ) {
        res.status(400).json({ error: 'Provide dataset kind and CSV content.' });
        return;
      }

      const lines = csvText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        res.status(400).json({ error: 'CSV must include header row and data rows.' });
        return;
      }

      const assets = await db.select().from(infrastructureAssets);
      const byCode = new Map(assets.map((a) => [a.assetCode.toUpperCase(), a]));
      const touchedIds = new Set<number>();
      let imported = 0;

      for (const line of lines.slice(1)) {
        const cols = line.split(',').map((c) => c.trim());
        const asset = byCode.get((cols[0] ?? '').toUpperCase());
        if (!asset) continue;

        if (kind === 'weather') {
          const rainfall = Number(cols[1]);
          const temperature = Number(cols[2]);
          const floodIdx = Number(cols[3] ?? 0.3);
          const obsDate = cols[4] || new Date().toISOString().slice(0, 10);
          const source = cols[5] || 'CSV Dataset Upload';
          if (Number.isNaN(rainfall) || Number.isNaN(temperature)) continue;

          await db.insert(environmentalRecords).values({
            assetId: asset.id,
            rainfall,
            rainfallIntensity:
              rainfall > 200
                ? 'extreme'
                : rainfall > 120
                  ? 'heavy'
                  : rainfall > 50
                    ? 'moderate'
                    : 'light',
            temperature,
            floodExposureIndex: Math.max(0, Math.min(1, floodIdx)),
            observationDate: obsDate,
            dataSource: source,
          });
          touchedIds.add(asset.id);
          imported++;
        } else {
          const adt = Number(cols[1]);
          const heavyPct = Number(cols[2] ?? 15);
          const recDate = cols[3] || new Date().toISOString().slice(0, 10);
          const source = cols[4] || 'CSV Traffic Upload';
          if (Number.isNaN(adt)) continue;

          await db.insert(trafficRecords).values({
            assetId: asset.id,
            averageDailyTraffic: Math.round(adt),
            heavyVehiclePercentage: heavyPct,
            trafficIntensity:
              adt > 35000
                ? 'extreme'
                : adt > 20000
                  ? 'high'
                  : adt > 8000
                    ? 'moderate'
                    : 'low',
            recordedAt: recDate,
            dataSource: source,
          });
          touchedIds.add(asset.id);
          imported++;
        }
      }

      for (const id of touchedIds) {
        await recalculateRiskForAsset(id);
      }

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'IMPORT_ENV_CSV',
        entityType: kind === 'weather' ? 'environmental_records' : 'traffic_records',
        entityId: String(imported),
        details: `Imported ${imported} ${kind} CSV records`,
      });

      res.json({ importedCount: imported, updatedAssets: touchedIds.size });
    } catch (error) {
      console.error('CSV import error:', error);
      res.status(500).json({ error: 'Failed to import CSV records' });
    }
  },
);

// Sync real-time Open-Meteo weather observation for a specific asset
app.post(
  '/api/environment/sync-open-meteo/:assetId',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (req: AuthRequest, res) => {
    try {
      const assetId = Number(req.params.assetId);
      const [asset] = await db
        .select()
        .from(infrastructureAssets)
        .where(eq(infrastructureAssets.id, assetId))
        .limit(1);

      if (!asset) {
        res.status(404).json({ error: 'Asset not found' });
        return;
      }

      const lat = Number(asset.latitude).toFixed(4);
      const lon = Number(asset.longitude).toFixed(4);
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&daily=precipitation_sum,temperature_2m_max&timezone=auto&forecast_days=3`;

      const apiRes = await fetch(url);
      if (!apiRes.ok) {
        res.status(502).json({
          error: 'External Open-Meteo weather API returned an error.',
        });
        return;
      }

      const data = (await apiRes.json()) as {
        daily?: {
          time?: string[];
          precipitation_sum?: number[];
          temperature_2m_max?: number[];
        };
      };

      const precipArr = data.daily?.precipitation_sum ?? [0];
      const tempArr = data.daily?.temperature_2m_max ?? [30];
      const totalRain3Day = precipArr.reduce((s, v) => s + (v || 0), 0);
      const maxTemp = Math.max(...tempArr);
      const obsDate =
        data.daily?.time?.[0] ?? new Date().toISOString().slice(0, 10);

      const intensity =
        totalRain3Day > 100
          ? 'extreme'
          : totalRain3Day > 50
            ? 'heavy'
            : totalRain3Day > 15
              ? 'moderate'
              : 'light';

      const [saved] = await db
        .insert(environmentalRecords)
        .values({
          assetId: asset.id,
          rainfall: Number(totalRain3Day.toFixed(1)),
          rainfallIntensity: intensity,
          temperature: Number(maxTemp.toFixed(1)),
          floodExposureIndex: Math.min(1, Number((totalRain3Day / 140).toFixed(2))),
          observationDate: obsDate,
          dataSource: 'Open-Meteo Public Forecast API',
        })
        .returning();

      await recalculateRiskForAsset(asset.id);
      res.status(201).json({ record: saved });
    } catch (error) {
      console.error('Open-Meteo sync error:', error);
      res.status(500).json({
        error: 'Unable to fetch external weather feed; log observation manually.',
      });
    }
  },
);

// Predictive Maintenance Planner & Tracking
app.get('/api/maintenance', requireAuth, attachDbUser, async (req, res) => {
  try {
    const statusFilter = String(req.query.status ?? 'all');
    const tasks = await db
      .select()
      .from(maintenanceTasks)
      .orderBy(desc(maintenanceTasks.createdAt));
    const assets = await db.select().from(infrastructureAssets);
    const usersList = await db.select().from(users);
    const riskMap = await getLatestRiskMap();

    const assetMap = new Map(assets.map((a) => [a.id, a]));
    const userMap = new Map(usersList.map((u) => [u.id, u]));

    let result = tasks.map((t) => {
      const a = assetMap.get(t.assetId);
      const u = t.assignedUserId ? userMap.get(t.assignedUserId) : null;
      return {
        ...t,
        assetCode: a?.assetCode ?? '',
        assetName: a?.assetName ?? 'Asset',
        assetType: a?.assetType ?? 'road',
        district: a?.district ?? '',
        riskScore: riskMap.get(t.assetId)?.riskScore ?? 0,
        riskCategory: riskMap.get(t.assetId)?.riskCategory ?? 'low',
        assignedUserName: u?.fullName ?? null,
      };
    });

    if (statusFilter !== 'all') {
      result = result.filter((r) => r.status === statusFilter);
    }

    // Also compute AI-prioritized recommendations for high/critical assets without open tasks
    const openAssetIds = new Set(
      tasks
        .filter((t) => t.status !== 'completed' && t.status !== 'verified')
        .map((t) => t.assetId),
    );

    const recommendations = assets
      .filter((a) => !openAssetIds.has(a.id))
      .map((a) => {
        const r = riskMap.get(a.id);
        const score = r?.riskScore ?? 0;
        const priorityScore = Number(
          (score * 0.75 + a.importanceScore * 2.5).toFixed(1),
        );
        const suggestedAction =
          score >= 75
            ? 'Urgent engineering review'
            : score >= 50
              ? 'Schedule detailed inspection'
              : score >= 25
                ? 'Preventive maintenance'
                : 'Routine monitoring';

        return {
          assetId: a.id,
          assetCode: a.assetCode,
          assetName: a.assetName,
          assetType: a.assetType,
          district: a.district,
          riskScore: score,
          riskCategory: r?.riskCategory ?? 'low',
          importanceScore: a.importanceScore,
          priorityScore,
          priorityLevel:
            score >= 75
              ? 'urgent'
              : score >= 50
                ? 'high'
                : score >= 25
                  ? 'medium'
                  : 'low',
          suggestedAction,
          reason: r?.explanation ?? 'Periodic evaluation recommended.',
          requiresHumanReview: true,
        };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore);

    res.json({ tasks: result, recommendations });
  } catch (error) {
    console.error('Maintenance fetch error:', error);
    res.status(500).json({ error: 'Failed to load maintenance plans' });
  }
});

app.post(
  '/api/maintenance',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer']),
  async (req: AuthRequest, res) => {
    try {
      const b = req.body ?? {};
      const assetId = Number(b.assetId);
      if (!assetId || !b.recommendedAction || !b.dueDate) {
        res.status(400).json({
          error: 'Asset, recommended action, and target due date are required.',
        });
        return;
      }

      const [created] = await db
        .insert(maintenanceTasks)
        .values({
          assetId,
          assignedUserId: b.assignedUserId ? Number(b.assignedUserId) : null,
          assignedTeam: String(b.assignedTeam || 'District Structural Unit'),
          priority: String(b.priority || 'medium'),
          recommendedAction: String(b.recommendedAction),
          reason: String(b.reason || 'Engineer-reviewed predictive maintenance schedule'),
          estimatedCost: Number(b.estimatedCost ?? 0),
          status: b.assignedUserId ? 'assigned' : String(b.status || 'pending'),
          startDate: b.startDate || null,
          dueDate: String(b.dueDate),
          reviewedByEngineer: Boolean(b.reviewedByEngineer ?? true),
        })
        .returning();

      await createNotification({
        userId: created.assignedUserId,
        targetRole: 'engineer',
        title: `Maintenance Task Scheduled (#${created.id})`,
        message: `${created.recommendedAction} — Target date: ${created.dueDate}.`,
        severity: created.priority === 'urgent' ? 'critical' : 'info',
        entityType: 'maintenance',
        entityId: created.id,
      });

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'CREATE_MAINTENANCE_TASK',
        entityType: 'maintenance_tasks',
        entityId: created.id,
        details: `Scheduled ${created.priority} maintenance for asset #${assetId}`,
      });

      res.status(201).json({ task: created });
    } catch (error) {
      console.error('Create maintenance error:', error);
      res.status(500).json({ error: 'Failed to schedule maintenance task' });
    }
  },
);

app.patch(
  '/api/maintenance/:id',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'inspector']),
  async (req: AuthRequest, res) => {
    try {
      const taskId = Number(req.params.id);
      const b = req.body ?? {};
      const [existing] = await db
        .select()
        .from(maintenanceTasks)
        .where(eq(maintenanceTasks.id, taskId))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Maintenance task not found' });
        return;
      }

      // Inspectors may submit completion photos/notes, while engineers/admins authorize status transitions & verification
      if (
        req.dbUser!.role === 'inspector' &&
        b.status &&
        b.status !== 'completed' &&
        b.status !== existing.status
      ) {
        res.status(403).json({
          error: 'Only Infrastructure Engineers or Admins may verify or reassign tasks.',
        });
        return;
      }

      const nextStatus = b.status ? String(b.status) : existing.status;
      const completionDate =
        nextStatus === 'completed' || nextStatus === 'verified'
          ? b.completionDate || existing.completionDate || new Date().toISOString().slice(0, 10)
          : existing.completionDate;

      const [updated] = await db
        .update(maintenanceTasks)
        .set({
          status: nextStatus,
          assignedUserId:
            b.assignedUserId !== undefined
              ? b.assignedUserId
                ? Number(b.assignedUserId)
                : null
              : existing.assignedUserId,
          assignedTeam: b.assignedTeam ?? existing.assignedTeam,
          priority: b.priority ?? existing.priority,
          startDate: b.startDate ?? existing.startDate,
          dueDate: b.dueDate ?? existing.dueDate,
          completionDate,
          completionNotes: b.completionNotes ?? existing.completionNotes,
          repairImageUrls: Array.isArray(b.repairImageUrls)
            ? b.repairImageUrls
            : existing.repairImageUrls,
          reviewedByEngineer:
            b.reviewedByEngineer !== undefined
              ? Boolean(b.reviewedByEngineer)
              : existing.reviewedByEngineer,
          updatedAt: new Date(),
        })
        .where(eq(maintenanceTasks.id, taskId))
        .returning();

      if (nextStatus === 'verified' && completionDate) {
        await db
          .update(infrastructureAssets)
          .set({
            lastMaintenanceDate: completionDate,
            currentCondition: 'good',
            updatedAt: new Date(),
          })
          .where(eq(infrastructureAssets.id, existing.assetId));
        await recalculateRiskForAsset(existing.assetId);
      }

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'UPDATE_MAINTENANCE_TASK',
        entityType: 'maintenance_tasks',
        entityId: taskId,
        details: `Updated status to ${nextStatus}`,
      });

      res.json({ task: updated });
    } catch (error) {
      console.error('Update maintenance error:', error);
      res.status(500).json({ error: 'Failed to update maintenance task' });
    }
  },
);

// Analytics & Reports
app.get(
  '/api/analytics',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (req, res) => {
    try {
      const districtFilter = String(req.query.district ?? 'all').toLowerCase();
      const typeFilter = String(req.query.assetType ?? 'all').toLowerCase();
      const riskFilter = String(req.query.riskCategory ?? 'all').toLowerCase();
      const dateFrom = String(req.query.dateFrom ?? '');
      const dateTo = String(req.query.dateTo ?? '');

      const [allAssets, allInspections, allMaint, riskMap] = await Promise.all([
        db.select().from(infrastructureAssets),
        db.select().from(inspections),
        db.select().from(maintenanceTasks),
        getLatestRiskMap(),
      ]);

      const filteredAssets = allAssets.filter((a) => {
        if (districtFilter !== 'all' && a.district.toLowerCase() !== districtFilter)
          return false;
        if (typeFilter !== 'all' && a.assetType !== typeFilter) return false;
        const rCat = riskMap.get(a.id)?.riskCategory ?? 'low';
        if (riskFilter !== 'all' && rCat !== riskFilter) return false;
        return true;
      });

      const allowedIds = new Set(filteredAssets.map((a) => a.id));

      // District-wise risk distribution
      const districtRiskMap = new Map<
        string,
        {
          district: string;
          avgRisk: number;
          count: number;
          highCritical: number;
          totalScore: number;
        }
      >();
      for (const a of filteredAssets) {
        const score = riskMap.get(a.id)?.riskScore ?? 0;
        const cat = riskMap.get(a.id)?.riskCategory ?? 'low';
        const curr = districtRiskMap.get(a.district) ?? {
          district: a.district,
          avgRisk: 0,
          count: 0,
          highCritical: 0,
          totalScore: 0,
        };
        curr.count++;
        curr.totalScore += score;
        if (cat === 'high' || cat === 'critical') curr.highCritical++;
        curr.avgRisk = Number((curr.totalScore / curr.count).toFixed(1));
        districtRiskMap.set(a.district, curr);
      }

      // Type comparison
      const typeStatsMap = new Map<
        string,
        { type: string; count: number; totalRisk: number; avgRisk: number }
      >();
      for (const a of filteredAssets) {
        const score = riskMap.get(a.id)?.riskScore ?? 0;
        const curr = typeStatsMap.get(a.assetType) ?? {
          type: a.assetType,
          count: 0,
          totalRisk: 0,
          avgRisk: 0,
        };
        curr.count++;
        curr.totalRisk += score;
        curr.avgRisk = Number((curr.totalRisk / curr.count).toFixed(1));
        typeStatsMap.set(a.assetType, curr);
      }

      // Filtered inspections
      const filteredInspections = allInspections.filter((i) => {
        if (!allowedIds.has(i.assetId)) return false;
        if (dateFrom && i.inspectionDate < dateFrom) return false;
        if (dateTo && i.inspectionDate > dateTo) return false;
        return true;
      });

      const monthlyInspectionsMap = new Map<
        string,
        { month: string; count: number; severe: number }
      >();
      const damageFreqMap = new Map<string, number>();

      for (const i of filteredInspections) {
        const m = i.inspectionDate.slice(0, 7);
        const mc = monthlyInspectionsMap.get(m) ?? { month: m, count: 0, severe: 0 };
        mc.count++;
        if (i.severity === 'high' || i.severity === 'critical') mc.severe++;
        monthlyInspectionsMap.set(m, mc);

        damageFreqMap.set(
          i.damageCategory,
          (damageFreqMap.get(i.damageCategory) ?? 0) + 1,
        );
      }

      // Maintenance expenditure
      const filteredMaint = allMaint.filter((m) => allowedIds.has(m.assetId));
      const expenditureByStatus = new Map<string, number>();
      let totalBudget = 0;
      for (const m of filteredMaint) {
        totalBudget += m.estimatedCost;
        expenditureByStatus.set(
          m.status,
          (expenditureByStatus.get(m.status) ?? 0) + m.estimatedCost,
        );
      }

      // Condition distribution
      const conditionMap = new Map<string, number>();
      for (const a of filteredAssets) {
        conditionMap.set(
          a.currentCondition,
          (conditionMap.get(a.currentCondition) ?? 0) + 1,
        );
      }

      res.json({
        summary: {
          assetCount: filteredAssets.length,
          inspectionCount: filteredInspections.length,
          maintenanceCount: filteredMaint.length,
          totalEstimatedExpenditure: totalBudget,
        },
        districtRisk: Array.from(districtRiskMap.values()),
        typeComparison: Array.from(typeStatsMap.values()),
        monthlyInspections: Array.from(monthlyInspectionsMap.values()).sort((a, b) =>
          a.month.localeCompare(b.month),
        ),
        damageFrequency: Array.from(damageFreqMap.entries())
          .map(([category, count]) => ({ category, count }))
          .sort((a, b) => b.count - a.count),
        expenditureByStatus: Array.from(expenditureByStatus.entries()).map(
          ([status, amount]) => ({ status, amount }),
        ),
        conditionDistribution: Array.from(conditionMap.entries()).map(
          ([condition, count]) => ({ condition, count }),
        ),
        modelMetrics: getRiskEngine().metrics,
        reportRows: filteredAssets.map((a) => {
          const r = riskMap.get(a.id);
          return {
            assetCode: a.assetCode,
            assetName: a.assetName,
            assetType: a.assetType,
            district: a.district,
            constructionYear: a.constructionYear,
            currentCondition: a.currentCondition,
            riskScore: r?.riskScore ?? 0,
            riskCategory: r?.riskCategory ?? 'low',
            recommendedUrgency: r?.recommendedUrgency ?? 'Routine monitoring',
            lastInspectionDate: a.lastInspectionDate ?? 'None',
          };
        }),
      });
    } catch (error) {
      console.error('Analytics error:', error);
      res.status(500).json({ error: 'Failed to load analytics' });
    }
  },
);

app.get(
  '/api/analytics/export-csv',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer', 'analyst']),
  async (_req, res) => {
    try {
      const assets = await db.select().from(infrastructureAssets);
      const riskMap = await getLatestRiskMap();

      const escapeCsv = (val: unknown) => {
        const s = String(val ?? '').replace(/"/g, '""');
        return `"${s}"`;
      };

      const header = [
        'Asset Code',
        'Asset Name',
        'Category',
        'District',
        'Location',
        'Construction Year',
        'Condition',
        'Daily Usage',
        'Risk Score',
        'Risk Category',
        'Model Version',
        'Recommended Urgency',
      ].join(',');

      const lines = assets.map((a) => {
        const r = riskMap.get(a.id);
        return [
          a.assetCode,
          a.assetName,
          a.assetType,
          a.district,
          a.location,
          a.constructionYear,
          a.currentCondition,
          a.estimatedDailyUsage,
          r?.riskScore ?? 0,
          r?.riskCategory ?? 'low',
          r?.modelVersion ?? 'InfraRisk-GBDT-RF-v1.0-Demo',
          r?.recommendedUrgency ?? 'Routine monitoring',
        ]
          .map(escapeCsv)
          .join(',');
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="infrawatch-risk-report.csv"',
      );
      res.send([header, ...lines].join('\n'));
    } catch (error) {
      console.error('Export CSV error:', error);
      res.status(500).json({ error: 'Failed to generate CSV report' });
    }
  },
);

// Administration: Users, Registration Requests, Departments, Audit Logs
app.get(
  '/api/admin/users',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'engineer']),
  async (_req, res) => {
    try {
      const [userRows, deptRows] = await Promise.all([
        db.select().from(users).orderBy(desc(users.createdAt)),
        db.select().from(departments),
      ]);
      const deptMap = new Map(deptRows.map((d) => [d.id, d]));
      res.json({
        users: userRows.map((u) => ({
          ...u,
          departmentName: u.departmentId
            ? deptMap.get(u.departmentId)?.departmentName ?? 'Unassigned'
            : 'Unassigned',
        })),
        departments: deptRows,
      });
    } catch (error) {
      console.error('Admin users error:', error);
      res.status(500).json({ error: 'Failed to load users' });
    }
  },
);

app.patch(
  '/api/admin/users/:id',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const targetId = Number(req.params.id);
      const b = req.body ?? {};
      const [updated] = await db
        .update(users)
        .set({
          fullName: b.fullName,
          designation: b.designation,
          phone: b.phone ?? null,
          role: VALID_ROLES.includes(b.role) ? b.role : undefined,
          status:
            b.status === 'active' ||
            b.status === 'pending' ||
            b.status === 'deactivated'
              ? b.status
              : undefined,
          departmentId: b.departmentId ? Number(b.departmentId) : null,
        })
        .where(eq(users.id, targetId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'User not found' });
        return;
      }

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'UPDATE_USER_ACCESS',
        entityType: 'users',
        entityId: targetId,
        details: `Set role=${updated.role}, status=${updated.status} for ${updated.email}`,
      });

      res.json({ user: updated });
    } catch (error) {
      console.error('Update user error:', error);
      res.status(500).json({ error: 'Failed to update user' });
    }
  },
);

app.get(
  '/api/admin/registration-requests',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin']),
  async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(registrationRequests)
        .orderBy(desc(registrationRequests.createdAt));
      res.json({ requests: rows });
    } catch (error) {
      console.error('Registration requests fetch error:', error);
      res.status(500).json({ error: 'Failed to load registration requests' });
    }
  },
);

app.patch(
  '/api/admin/registration-requests/:id',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const reqId = Number(req.params.id);
      const { status, role } = req.body ?? {};
      if (status !== 'approved' && status !== 'rejected') {
        res.status(400).json({ error: 'Status must be approved or rejected.' });
        return;
      }

      const [updated] = await db
        .update(registrationRequests)
        .set({
          status,
          requestedRole: VALID_ROLES.includes(role) ? role : undefined,
        })
        .where(eq(registrationRequests.id, reqId))
        .returning();

      if (!updated) {
        res.status(404).json({ error: 'Request not found' });
        return;
      }

      // Sync existing user record if already authenticated
      await db
        .update(users)
        .set({
          role: updated.requestedRole,
          status: status === 'approved' ? 'active' : 'deactivated',
        })
        .where(eq(users.email, updated.email));

      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: `REGISTRATION_${status.toUpperCase()}`,
        entityType: 'registration_requests',
        entityId: reqId,
        details: `${updated.email} (${updated.requestedRole})`,
      });

      res.json({ request: updated });
    } catch (error) {
      console.error('Review request error:', error);
      res.status(500).json({ error: 'Failed to review request' });
    }
  },
);

app.post(
  '/api/admin/departments',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin']),
  async (req: AuthRequest, res) => {
    try {
      const { departmentName, location, jurisdictionCode } = req.body ?? {};
      if (!departmentName || !location) {
        res
          .status(400)
          .json({ error: 'Department name and location are required.' });
        return;
      }
      const [created] = await db
        .insert(departments)
        .values({
          departmentName: String(departmentName).trim(),
          location: String(location).trim(),
          jurisdictionCode: String(jurisdictionCode || 'PWD-UNIT').trim(),
        })
        .returning();
      await logActivity({
        userId: req.dbUser!.id,
        userEmail: req.dbUser!.email,
        action: 'CREATE_DEPARTMENT',
        entityType: 'departments',
        entityId: created.id,
        details: created.departmentName,
      });
      res.status(201).json({ department: created });
    } catch (error) {
      console.error('Create department error:', error);
      res.status(400).json({ error: 'Department already exists or invalid.' });
    }
  },
);

app.get(
  '/api/admin/activity-logs',
  requireAuth,
  attachDbUser,
  requireRole(['super_admin', 'analyst']),
  async (_req, res) => {
    try {
      const rows = await db
        .select()
        .from(activityLogs)
        .orderBy(desc(activityLogs.createdAt))
        .limit(80);
      res.json({ logs: rows });
    } catch (error) {
      console.error('Activity logs error:', error);
      res.status(500).json({ error: 'Failed to load audit logs' });
    }
  },
);

// Notifications
app.get('/api/notifications', requireAuth, attachDbUser, async (req: AuthRequest, res) => {
  try {
    const dbUser = req.dbUser!;
    const rows = await db
      .select()
      .from(notifications)
      .orderBy(desc(notifications.createdAt))
      .limit(50);

    const visible = rows.filter(
      (n) =>
        (n.userId === null || n.userId === dbUser.id) &&
        (n.targetRole === null ||
          n.targetRole === dbUser.role ||
          dbUser.role === 'super_admin'),
    );

    res.json({ notifications: visible });
  } catch (error) {
    console.error('Notifications fetch error:', error);
    res.status(500).json({ error: 'Failed to load notifications' });
  }
});

app.patch(
  '/api/notifications/:id/read',
  requireAuth,
  attachDbUser,
  async (req: AuthRequest, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ error: 'Invalid notification ID' });
        return;
      }
      const dbUser = req.dbUser!;
      const [existing] = await db
        .select()
        .from(notifications)
        .where(eq(notifications.id, id))
        .limit(1);

      if (!existing) {
        res.status(404).json({ error: 'Notification not found' });
        return;
      }

      const canAccess =
        (existing.userId === null || existing.userId === dbUser.id) &&
        (existing.targetRole === null ||
          existing.targetRole === dbUser.role ||
          dbUser.role === 'super_admin');
      if (!canAccess) {
        res.status(403).json({ error: 'Access denied to this notification' });
        return;
      }

      const [updated] = await db
        .update(notifications)
        .set({ readStatus: true })
        .where(eq(notifications.id, id))
        .returning();
      res.json({ notification: updated });
    } catch (error) {
      console.error('Mark notification read error:', error);
      res.status(500).json({ error: 'Failed to update notification' });
    }
  },
);

app.post(
  '/api/notifications/read-all',
  requireAuth,
  attachDbUser,
  async (req: AuthRequest, res) => {
    try {
      const dbUser = req.dbUser!;
      const rows = await db.select().from(notifications);
      const ids = rows
        .filter(
          (n) =>
            !n.readStatus &&
            (n.userId === null || n.userId === dbUser.id) &&
            (n.targetRole === null ||
              n.targetRole === dbUser.role ||
              dbUser.role === 'super_admin'),
        )
        .map((n) => n.id);

      if (ids.length > 0) {
        await db
          .update(notifications)
          .set({ readStatus: true })
          .where(inArray(notifications.id, ids));
      }
      res.json({ updatedCount: ids.length });
    } catch (error) {
      console.error('Read all notifications error:', error);
      res.status(500).json({ error: 'Failed to mark notifications as read' });
    }
  },
);

async function startServer() {
  validateEnvironment();
  const PORT = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use('/api/*', (_req, res) => {
      res.status(404).json({ error: 'API endpoint not found' });
    });
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InfraWatch server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
