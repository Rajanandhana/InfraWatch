import { desc, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  activityLogs,
  departments,
  environmentalRecords,
  infrastructureAssets,
  inspections,
  maintenanceTasks,
  notifications,
  riskAssessments,
  trafficRecords,
} from './schema.ts';
import { recalculateRiskForAsset } from './queries.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureInitialSeed(): Promise<void> {
  if (seedPromise) return seedPromise;
  seedPromise = runSeedIfNeeded().catch((err) => {
    seedPromise = null;
    throw err;
  });
  return seedPromise;
}

async function runSeedIfNeeded(): Promise<void> {
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(departments);

  if (count > 0) {
    // Ensure existing assets are scored with the latest calibrated model version
    const latestRisk = await db
      .select()
      .from(riskAssessments)
      .orderBy(desc(riskAssessments.assessedAt))
      .limit(1);
    if (
      latestRisk.length > 0 &&
      latestRisk[0].modelVersion !== 'InfraRisk-GBDT-RF-v1.1-Calibrated'
    ) {
      const allAssets = await db.select().from(infrastructureAssets);
      for (const a of allAssets) {
        await recalculateRiskForAsset(a.id);
      }
    }
    return;
  }

  // 1. Seed Departments
  await db.insert(departments).values([
    {
      departmentName: 'State Highways & Bridges Directorate',
      location: 'Chennai Metro Circle',
      jurisdictionCode: 'SHBD-TN01',
    },
    {
      departmentName: 'Western Corridor Culvert & Drainage Unit',
      location: 'Coimbatore Circle',
      jurisdictionCode: 'WCDU-TN02',
    },
    {
      departmentName: 'Southern Regional Structural Maintenance Wing',
      location: 'Madurai & Trichy Division',
      jurisdictionCode: 'SRMW-TN03',
    },
  ]);

  // 2. Seed 8 realistic public infrastructure assets (clearly marked isDemoLocation: true)
  const insertedAssets = await db
    .insert(infrastructureAssets)
    .values([
      {
        assetCode: 'INF-BR-101',
        assetName: 'Adyar River Prestressed Viaduct (Demo)',
        assetType: 'bridge',
        subCategory: 'Prestressed Concrete Box Girder Bridge',
        district: 'Chennai',
        location: 'Guindy - Adyar Corridor',
        latitude: 13.0068,
        longitude: 80.2206,
        isDemoLocation: true,
        constructionYear: 1994,
        lastInspectionDate: '2026-11-18',
        lastMaintenanceDate: '2019-06-15',
        currentCondition: 'poor',
        trafficExposure: 'severe',
        estimatedDailyUsage: 42500,
        importanceScore: 10,
        description:
          'Major arterial river crossing carrying heavy freight and commuter traffic. Expansion joints and pier bearings require cyclic fatigue monitoring.',
        imageUrls: ['/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg'],
      },
      {
        assetCode: 'INF-RD-204',
        assetName: 'NH-48 Sriperumbudur Freight Stretch (Demo)',
        assetType: 'road',
        subCategory: '4-Lane Bituminous National Highway',
        district: 'Kanchipuram',
        location: 'Sriperumbudur Industrial Belt',
        latitude: 12.9675,
        longitude: 79.9419,
        isDemoLocation: true,
        constructionYear: 2008,
        lastInspectionDate: '2026-11-28',
        lastMaintenanceDate: '2022-03-10',
        currentCondition: 'poor',
        trafficExposure: 'severe',
        estimatedDailyUsage: 38200,
        importanceScore: 9,
        description:
          'High-tonnage industrial logistics corridor exhibiting recurring fatigue cracking and edge potholes after monsoon spells.',
        imageUrls: ['/src/assets/images/road_surface_pothole_1797096166721.jpg'],
      },
      {
        assetCode: 'INF-CV-309',
        assetName: 'Noyyal Basin Stormwater Box Culvert (Demo)',
        assetType: 'culvert',
        subCategory: 'Twin-Cell RCC Box Culvert',
        district: 'Coimbatore',
        location: 'Avinashi Bypass Channel',
        latitude: 11.0168,
        longitude: 76.9558,
        isDemoLocation: true,
        constructionYear: 1999,
        lastInspectionDate: '2026-10-22',
        lastMaintenanceDate: '2020-08-19',
        currentCondition: 'fair',
        trafficExposure: 'high',
        estimatedDailyUsage: 18900,
        importanceScore: 8,
        description:
          'Cross-drainage stormwater box culvert subject to seasonal silt accumulation and wingwall scour during peak monsoon runoff.',
        imageUrls: ['/src/assets/images/culvert_drainage_structure_1797096167058.jpg'],
      },
      {
        assetCode: 'INF-BR-115',
        assetName: 'Cauvery Grand Trunk Road Steel-Concrete Span (Demo)',
        assetType: 'bridge',
        subCategory: 'Composite Girder River Bridge',
        district: 'Tiruchirappalli',
        location: 'Srirangam Approach',
        latitude: 10.8505,
        longitude: 78.6914,
        isDemoLocation: true,
        constructionYear: 1986,
        lastInspectionDate: '2026-11-05',
        lastMaintenanceDate: '2017-11-02',
        currentCondition: 'critical',
        trafficExposure: 'high',
        estimatedDailyUsage: 27400,
        importanceScore: 9,
        description:
          'Aging river crossing showing rebar spalling along soffit beams and moisture seepage near abutment joints.',
        imageUrls: ['/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg'],
      },
      {
        assetCode: 'INF-RD-218',
        assetName: 'Madurai Ring Road Junction Flyover Approach (Demo)',
        assetType: 'road',
        subCategory: 'Urban Arterial Asphalt Corridor',
        district: 'Madurai',
        location: 'Mattuthavani Ring Sector',
        latitude: 9.9391,
        longitude: 78.1578,
        isDemoLocation: true,
        constructionYear: 2016,
        lastInspectionDate: '2026-12-01',
        lastMaintenanceDate: '2025-05-14',
        currentCondition: 'good',
        trafficExposure: 'high',
        estimatedDailyUsage: 29100,
        importanceScore: 8,
        description:
          'Recently resurfaced urban arterial ring corridor with sound wearing course and functional roadside drainage.',
        imageUrls: ['/src/assets/images/highway_corridor_aerial_1797096166320.jpg'],
      },
      {
        assetCode: 'INF-CV-322',
        assetName: 'Vaigai Tributary Pipe-Arch Culvert (Demo)',
        assetType: 'culvert',
        subCategory: 'RCC Pipe-Arch Drainage Culvert',
        district: 'Madurai',
        location: 'Thiruparankundram Rural Link',
        latitude: 9.8825,
        longitude: 78.0715,
        isDemoLocation: true,
        constructionYear: 2004,
        lastInspectionDate: '2026-09-14',
        lastMaintenanceDate: '2023-02-20',
        currentCondition: 'fair',
        trafficExposure: 'moderate',
        estimatedDailyUsage: 8400,
        importanceScore: 6,
        description:
          'Semi-urban cross-drainage culvert serving agricultural transport and local bus routes.',
        imageUrls: ['/src/assets/images/culvert_drainage_structure_1797096167058.jpg'],
      },
      {
        assetCode: 'INF-RD-231',
        assetName: 'Salem - Yercaud Foothill Expressway Segment (Demo)',
        assetType: 'road',
        subCategory: 'Divided Concrete-Asphalt Composite Highway',
        district: 'Salem',
        location: 'Hasthampatti Foothill Grade',
        latitude: 11.6854,
        longitude: 78.1592,
        isDemoLocation: true,
        constructionYear: 2020,
        lastInspectionDate: '2026-11-30',
        lastMaintenanceDate: '2025-11-10',
        currentCondition: 'excellent',
        trafficExposure: 'moderate',
        estimatedDailyUsage: 14200,
        importanceScore: 7,
        description:
          'Modernized hillside connector with retaining shoulders and high skid-resistance asphalt overlay.',
        imageUrls: ['/src/assets/images/highway_corridor_aerial_1797096166320.jpg'],
      },
      {
        assetCode: 'INF-BR-140',
        assetName: 'Palar Basin Highway Overpass (Demo)',
        assetType: 'bridge',
        subCategory: '2-Span Reinforced Concrete Overpass',
        district: 'Vellore',
        location: 'Katpadi Rail Crossing Approach',
        latitude: 12.9698,
        longitude: 79.1452,
        isDemoLocation: true,
        constructionYear: 2011,
        lastInspectionDate: '2026-10-12',
        lastMaintenanceDate: '2024-04-08',
        currentCondition: 'good',
        trafficExposure: 'high',
        estimatedDailyUsage: 24800,
        importanceScore: 8,
        description:
          'Grade-separated rail overpass experiencing steady commuter volume and moderate summer thermal expansion.',
        imageUrls: ['/src/assets/images/road_maintenance_crew_1797096167925.jpg'],
      },
    ])
    .returning();

  const [adyarBridge, nh48Road, noyyalCulvert, cauveryBridge, maduraiRoad, vaigaiCulvert, salemRoad, palarBridge] =
    insertedAssets;

  // 3. Seed Inspections
  await db.insert(inspections).values([
    {
      assetId: adyarBridge.id,
      inspectorName: 'Er. Karthik Subramanian',
      inspectionDate: '2026-11-18',
      inspectionType: 'post_monsoon',
      damageCategory: 'Concrete cracks',
      severity: 'high',
      description:
        'Hairline shear cracking observed near Pier P3 cap beam alongside elastomeric bearing compression wear.',
      imageUrls: ['/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg'],
      locationNotes: 'Pier P3 Northbound Span',
      recommendedAction: 'Schedule detailed non-destructive ultrasonic concrete testing.',
    },
    {
      assetId: nh48Road.id,
      inspectorName: 'Er. Meenakshi Sundaram',
      inspectionDate: '2026-11-28',
      inspectionType: 'routine',
      damageCategory: 'Potholes',
      severity: 'high',
      description:
        'Alligator fatigue cracking and 65mm deep wheel-path potholes along outer freight lane KM 34+200.',
      imageUrls: ['/src/assets/images/road_surface_pothole_1797096166721.jpg'],
      locationNotes: 'KM 34+200 Westbound Heavy Lane',
      recommendedAction: 'Mill-and-overlay patching with tack coat sealing.',
    },
    {
      assetId: nh48Road.id,
      inspectorName: 'Er. Meenakshi Sundaram',
      inspectionDate: '2026-08-14',
      inspectionType: 'routine',
      damageCategory: 'Surface cracks',
      severity: 'moderate',
      description:
        'Longitudinal reflective cracking progressing along shoulder joint.',
      imageUrls: ['/src/assets/images/road_surface_pothole_1797096166721.jpg'],
      locationNotes: 'KM 33+800 Shoulder',
      recommendedAction: 'Bitumen crack sealing before monsoon onset.',
    },
    {
      assetId: noyyalCulvert.id,
      inspectorName: 'Er.Aravind Raj',
      inspectionDate: '2026-10-22',
      inspectionType: 'post_monsoon',
      damageCategory: 'Blockage',
      severity: 'high',
      description:
        '35% hydraulic cross-section obstructed by sediment and debris; minor apron scour at downstream outlet.',
      imageUrls: ['/src/assets/images/culvert_drainage_structure_1797096167058.jpg'],
      locationNotes: 'Inlet Chamber & Downstream Apron',
      recommendedAction: 'Desilt culvert barrel and reinforce riprap stone pitching.',
    },
    {
      assetId: cauveryBridge.id,
      inspectorName: 'Er. Kavitha Narayanan',
      inspectionDate: '2026-11-05',
      inspectionType: 'structural_audit',
      damageCategory: 'Corrosion',
      severity: 'critical',
      description:
        'Exposed reinforcement bars with rust staining on Span 4 soffit and degraded drainage spouts causing water ingress.',
      imageUrls: ['/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg'],
      locationNotes: 'Span 4 Mid-Deck Soffit',
      recommendedAction: 'Urgent structural engineering review and load restriction assessment.',
    },
    {
      assetId: maduraiRoad.id,
      inspectorName: 'Er. Praveen Kumar',
      inspectionDate: '2026-12-01',
      inspectionType: 'routine',
      damageCategory: 'Surface deterioration',
      severity: 'low',
      description:
        'Minor raveling along deceleration taper; wearing course integrity remains strong.',
      imageUrls: ['/src/assets/images/highway_corridor_aerial_1797096166320.jpg'],
      locationNotes: 'Exit Ramp B',
      recommendedAction: 'Routine monitoring during next quarterly cycle.',
    },
    {
      assetId: vaigaiCulvert.id,
      inspectorName: 'Er. Praveen Kumar',
      inspectionDate: '2026-09-14',
      inspectionType: 'routine',
      damageCategory: 'Erosion',
      severity: 'moderate',
      description:
        'Soil embankment washout on western wingwall flank following localized storm.',
      imageUrls: ['/src/assets/images/culvert_drainage_structure_1797096167058.jpg'],
      locationNotes: 'West Wingwall Embankment',
      recommendedAction: 'Backfill compacted gravel and restore gabion protection.',
    },
    {
      assetId: salemRoad.id,
      inspectorName: 'Er. Divya Bharathi',
      inspectionDate: '2026-11-30',
      inspectionType: 'routine',
      damageCategory: 'Surface cracks',
      severity: 'low',
      description:
        'No structural defects observed; lane markings and drainage kerbs intact.',
      imageUrls: ['/src/assets/images/highway_corridor_aerial_1797096166320.jpg'],
      locationNotes: 'KM 2+100 Ascent',
      recommendedAction: 'Routine annual monitoring.',
    },
    {
      assetId: palarBridge.id,
      inspectorName: 'Er. Karthik Subramanian',
      inspectionDate: '2026-10-12',
      inspectionType: 'routine',
      damageCategory: 'Water damage',
      severity: 'moderate',
      description:
        'Damp staining around expansion joint seal; deck slab concrete sound.',
      imageUrls: ['/src/assets/images/road_maintenance_crew_1797096167925.jpg'],
      locationNotes: 'Expansion Joint J2',
      recommendedAction: 'Replace elastomeric joint strip during scheduled maintenance.',
    },
  ]);

  // 4. Seed Environmental & Weather Exposure Records (Synthetic / IMD-style baseline)
  await db.insert(environmentalRecords).values([
    {
      assetId: adyarBridge.id,
      rainfall: 248.5,
      rainfallIntensity: 'heavy',
      temperature: 33.4,
      floodExposureIndex: 0.78,
      observationDate: '2026-11-20',
      dataSource: 'IMD Coastal Station Reference (Demo)',
    },
    {
      assetId: nh48Road.id,
      rainfall: 192.0,
      rainfallIntensity: 'heavy',
      temperature: 35.1,
      floodExposureIndex: 0.62,
      observationDate: '2026-11-20',
      dataSource: 'Regional Automated Rain Gauge (Demo)',
    },
    {
      assetId: noyyalCulvert.id,
      rainfall: 215.4,
      rainfallIntensity: 'heavy',
      temperature: 30.2,
      floodExposureIndex: 0.84,
      observationDate: '2026-10-25',
      dataSource: 'Basin Hydrology Feed (Demo)',
    },
    {
      assetId: cauveryBridge.id,
      rainfall: 265.0,
      rainfallIntensity: 'extreme',
      temperature: 34.8,
      floodExposureIndex: 0.86,
      observationDate: '2026-11-08',
      dataSource: 'IMD Basin Telemetry (Demo)',
    },
    {
      assetId: maduraiRoad.id,
      rainfall: 98.2,
      rainfallIntensity: 'moderate',
      temperature: 36.4,
      floodExposureIndex: 0.24,
      observationDate: '2026-11-29',
      dataSource: 'IMD Regional Dataset (Demo)',
    },
    {
      assetId: vaigaiCulvert.id,
      rainfall: 134.5,
      rainfallIntensity: 'moderate',
      temperature: 35.8,
      floodExposureIndex: 0.52,
      observationDate: '2026-09-18',
      dataSource: 'Manual Field Gauge (Demo)',
    },
    {
      assetId: salemRoad.id,
      rainfall: 82.0,
      rainfallIntensity: 'light',
      temperature: 29.5,
      floodExposureIndex: 0.14,
      observationDate: '2026-11-28',
      dataSource: 'IMD Regional Dataset (Demo)',
    },
    {
      assetId: palarBridge.id,
      rainfall: 118.0,
      rainfallIntensity: 'moderate',
      temperature: 34.0,
      floodExposureIndex: 0.35,
      observationDate: '2026-10-15',
      dataSource: 'IMD Regional Dataset (Demo)',
    },
  ]);

  // 5. Seed Traffic Records
  await db.insert(trafficRecords).values([
    {
      assetId: adyarBridge.id,
      averageDailyTraffic: 42500,
      heavyVehiclePercentage: 26.5,
      trafficIntensity: 'extreme',
      recordedAt: '2026-11-22',
      dataSource: 'Metropolitan Traffic Sensor (Demo)',
    },
    {
      assetId: nh48Road.id,
      averageDailyTraffic: 38200,
      heavyVehiclePercentage: 44.0,
      trafficIntensity: 'extreme',
      recordedAt: '2026-11-25',
      dataSource: 'Toll Plaza Weigh-In-Motion (Demo)',
    },
    {
      assetId: noyyalCulvert.id,
      averageDailyTraffic: 18900,
      heavyVehiclePercentage: 22.0,
      trafficIntensity: 'high',
      recordedAt: '2026-10-20',
      dataSource: 'State Highway Census (Demo)',
    },
    {
      assetId: cauveryBridge.id,
      averageDailyTraffic: 27400,
      heavyVehiclePercentage: 31.5,
      trafficIntensity: 'high',
      recordedAt: '2026-11-04',
      dataSource: 'Regional Axle Counter (Demo)',
    },
    {
      assetId: maduraiRoad.id,
      averageDailyTraffic: 29100,
      heavyVehiclePercentage: 18.0,
      trafficIntensity: 'high',
      recordedAt: '2026-11-30',
      dataSource: 'State Highway Census (Demo)',
    },
    {
      assetId: vaigaiCulvert.id,
      averageDailyTraffic: 8400,
      heavyVehiclePercentage: 14.5,
      trafficIntensity: 'moderate',
      recordedAt: '2026-09-12',
      dataSource: 'Manual Classified Count (Demo)',
    },
    {
      assetId: salemRoad.id,
      averageDailyTraffic: 14200,
      heavyVehiclePercentage: 11.0,
      trafficIntensity: 'moderate',
      recordedAt: '2026-11-28',
      dataSource: 'State Highway Census (Demo)',
    },
    {
      assetId: palarBridge.id,
      averageDailyTraffic: 24800,
      heavyVehiclePercentage: 21.0,
      trafficIntensity: 'high',
      recordedAt: '2026-10-10',
      dataSource: 'State Highway Census (Demo)',
    },
  ]);

  // 6. Run real ML risk prediction engine for all seeded assets
  for (const asset of insertedAssets) {
    await recalculateRiskForAsset(asset.id);
  }

  // 7. Seed Maintenance Tasks
  await db.insert(maintenanceTasks).values([
    {
      assetId: cauveryBridge.id,
      assignedTeam: 'Bridge Rehabilitation & NDT Unit',
      priority: 'urgent',
      recommendedAction:
        'Urgent engineering review: Rebar corrosion treatment, soffit grouting, and drainage spout replacement',
      reason: 'Critical risk score driven by exposed corroded rebar, age (40 yrs), and flood exposure.',
      estimatedCost: 1850000,
      status: 'in_progress',
      startDate: '2026-12-02',
      dueDate: '2026-12-22',
      reviewedByEngineer: true,
      repairImageUrls: ['/src/assets/images/road_maintenance_crew_1797096167925.jpg'],
    },
    {
      assetId: adyarBridge.id,
      assignedTeam: 'Chennai Structural Pier Division',
      priority: 'high',
      recommendedAction:
        'Schedule detailed inspection & elastomeric bearing replacement on Pier P3',
      reason: 'High cyclic freight load and shear crack observation on Pier P3 cap beam.',
      estimatedCost: 1240000,
      status: 'assigned',
      startDate: '2026-12-10',
      dueDate: '2027-01-10',
      reviewedByEngineer: true,
    },
    {
      assetId: nh48Road.id,
      assignedTeam: 'Kanchipuram Bituminous Resurfacing Crew',
      priority: 'high',
      recommendedAction:
        'Preventive maintenance: Deep mill-and-overlay patching across KM 33+500 to KM 35+000',
      reason: '44% heavy freight axle share accelerating asphalt fatigue potholes.',
      estimatedCost: 920000,
      status: 'pending',
      dueDate: '2026-12-30',
      reviewedByEngineer: false,
    },
    {
      assetId: noyyalCulvert.id,
      assignedTeam: 'Coimbatore Hydraulic Maintenance Squad',
      priority: 'medium',
      recommendedAction:
        'Culvert barrel desilting and downstream stone apron stabilization',
      reason: '35% stormwater channel blockage raising flood backwater risk.',
      estimatedCost: 340000,
      status: 'completed',
      startDate: '2026-11-01',
      dueDate: '2026-11-25',
      completionDate: '2026-11-21',
      completionNotes: 'Desilted 42 cubic meters of debris; wingwall riprap grouted.',
      reviewedByEngineer: true,
      repairImageUrls: ['/src/assets/images/culvert_drainage_structure_1797096167058.jpg'],
    },
    {
      assetId: palarBridge.id,
      assignedTeam: 'Vellore Highway Maintenance Unit',
      priority: 'medium',
      recommendedAction: 'Replace elastomeric expansion joint seal J2',
      reason: 'Prevent water seepage into pier cap during upcoming seasonal rains.',
      estimatedCost: 265000,
      status: 'verified',
      startDate: '2026-10-20',
      dueDate: '2026-11-12',
      completionDate: '2026-11-09',
      completionNotes: 'Expansion seal installed and hydro-tested.',
      reviewedByEngineer: true,
      repairImageUrls: ['/src/assets/images/road_maintenance_crew_1797096167925.jpg'],
    },
  ]);

  // 8. Seed Initial Notifications & Activity Logs
  await db.insert(notifications).values([
    {
      targetRole: 'engineer',
      title: 'Urgent Structural Review Flagged: INF-BR-115',
      message:
        'Cauvery Grand Trunk Road Steel-Concrete Span exceeded the critical risk threshold (75+). Engineer verification required.',
      severity: 'critical',
      entityType: 'asset',
      entityId: cauveryBridge.id,
    },
    {
      targetRole: 'inspector',
      title: 'Post-Monsoon Audit Due: Noyyal Basin Culvert',
      message:
        'Verify desilting completion and wingwall erosion stability before next rain cycle.',
      severity: 'warning',
      entityType: 'asset',
      entityId: noyyalCulvert.id,
    },
    {
      targetRole: null,
      title: 'ML Risk Baseline Model Calibrated',
      message:
        'InfraRisk-GBDT-RF-v1.0-Demo scored all 8 demonstration assets across 3 infrastructure categories.',
      severity: 'info',
      entityType: 'system',
    },
  ]);

  await db.insert(activityLogs).values([
    {
      userEmail: 'system@infrawatch.gov',
      action: 'SEED_DEMONSTRATION_CORPUS',
      entityType: 'infrastructure_assets',
      entityId: '8',
      details:
        'Initialized 8 clearly labeled demonstration infrastructure assets with baseline ML risk assessments.',
    },
  ]);
}
