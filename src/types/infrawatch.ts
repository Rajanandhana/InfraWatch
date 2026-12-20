export type UserRole = 'super_admin' | 'engineer' | 'inspector' | 'analyst';

export type AssetType = 'road' | 'bridge' | 'culvert';
export type RiskCategory = 'low' | 'moderate' | 'high' | 'critical';

export interface ContributingFactor {
  feature: string;
  label: string;
  value: string;
  impact: number;
  direction: 'increases' | 'reduces';
  description: string;
}

export interface RiskAssessment {
  id: number;
  assetId: number;
  riskScore: number;
  riskCategory: RiskCategory;
  rfScore: number;
  gbdtScore: number;
  baselineScore: number;
  modelVersion: string;
  datasetSource: string;
  isSyntheticTrained: boolean;
  recommendedUrgency: string;
  explanation: string;
  contributingFactors: ContributingFactor[];
  assessedAt: string;
}

export interface InfrastructureAsset {
  id: number;
  assetCode: string;
  assetName: string;
  assetType: AssetType;
  subCategory: string;
  district: string;
  location: string;
  latitude: number;
  longitude: number;
  isDemoLocation: boolean;
  constructionYear: number;
  lastInspectionDate: string | null;
  lastMaintenanceDate: string | null;
  currentCondition: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  trafficExposure: 'low' | 'moderate' | 'high' | 'severe';
  estimatedDailyUsage: number;
  importanceScore: number;
  description: string;
  imageUrls: string[];
  latestRisk?: RiskAssessment | null;
  inspectionCount?: number;
  openMaintenanceCount?: number;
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

export interface InspectionRecord {
  id: number;
  assetId: number;
  assetCode?: string;
  assetName?: string;
  assetType?: AssetType;
  district?: string;
  inspectorName: string;
  inspectionDate: string;
  inspectionType: string;
  damageCategory: string;
  severity: 'low' | 'moderate' | 'high' | 'critical';
  description: string;
  imageUrls: string[];
  locationNotes: string;
  recommendedAction: string;
  aiVisionAnalysis: VisionAnalysisResult | null;
  createdAt: string;
}

export interface EnvironmentalRecord {
  id: number;
  assetId: number;
  assetCode?: string;
  assetName?: string;
  district?: string;
  rainfall: number;
  rainfallIntensity: string;
  temperature: number;
  floodExposureIndex: number;
  observationDate: string;
  dataSource: string;
}

export interface TrafficRecord {
  id: number;
  assetId: number;
  assetCode?: string;
  assetName?: string;
  district?: string;
  averageDailyTraffic: number;
  heavyVehiclePercentage: number;
  trafficIntensity: string;
  recordedAt: string;
  dataSource: string;
}

export interface MaintenanceTask {
  id: number;
  assetId: number;
  assetCode?: string;
  assetName?: string;
  assetType?: AssetType;
  district?: string;
  riskScore?: number;
  riskCategory?: RiskCategory;
  assignedUserId: number | null;
  assignedUserName?: string | null;
  assignedTeam: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  recommendedAction: string;
  reason: string;
  estimatedCost: number;
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'verified';
  startDate: string | null;
  dueDate: string;
  completionDate: string | null;
  repairImageUrls: string[];
  completionNotes: string;
  reviewedByEngineer: boolean;
}

export interface ModelMetricRow {
  modelName: string;
  algorithm: string;
  rmse: number;
  mae: number;
  r2: number;
  tierAccuracy: number;
  datasetNote: string;
}

export interface NotificationItem {
  id: number;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'critical';
  entityType: string | null;
  entityId: number | null;
  readStatus: boolean;
  createdAt: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  phone: string | null;
  departmentId: number | null;
  departmentName?: string;
  designation: string;
  role: UserRole;
  profileImage: string | null;
  status: 'active' | 'pending' | 'deactivated';
  createdAt: string;
}

export interface Department {
  id: number;
  departmentName: string;
  location: string;
  jurisdictionCode: string;
}
