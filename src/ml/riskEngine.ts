import type { ContributingFactor } from '../db/schema.ts';

export interface AssetFeatureInput {
  assetType: 'road' | 'bridge' | 'culvert';
  constructionYear: number;
  currentCondition: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  trafficExposure: 'low' | 'moderate' | 'high' | 'severe';
  estimatedDailyUsage: number;
  lastMaintenanceDate: string | null;
  lastInspectionDate: string | null;
  importanceScore: number;
  inspections: Array<{
    severity: string;
    inspectionDate: string;
    damageCategory: string;
  }>;
  environmentalRecords: Array<{
    rainfall: number;
    temperature: number;
    floodExposureIndex: number;
    observationDate: string;
  }>;
  trafficRecords: Array<{
    averageDailyTraffic: number;
    heavyVehiclePercentage: number;
  }>;
}

export interface EngineeredFeatures {
  ageYears: number;
  conditionIndex: number;
  damageFrequency: number;
  maxRecentSeverity: number;
  trafficLoadIndex: number;
  heavyVehicleRatio: number;
  rainfallExposureIndex: number;
  floodRiskIndex: number;
  yearsSinceMaintenance: number;
  structuralSensitivity: number;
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

export interface RiskPredictionOutput {
  riskScore: number;
  riskCategory: 'low' | 'moderate' | 'high' | 'critical';
  rfScore: number;
  gbdtScore: number;
  baselineScore: number;
  modelVersion: string;
  datasetSource: string;
  isSyntheticTrained: boolean;
  recommendedUrgency: string;
  recommendedAction: string;
  explanation: string;
  contributingFactors: ContributingFactor[];
  engineeredFeatures: EngineeredFeatures;
  missingDataWarnings: string[];
}

const FEATURE_KEYS: Array<keyof EngineeredFeatures> = [
  'ageYears',
  'conditionIndex',
  'damageFrequency',
  'maxRecentSeverity',
  'trafficLoadIndex',
  'heavyVehicleRatio',
  'rainfallExposureIndex',
  'floodRiskIndex',
  'yearsSinceMaintenance',
  'structuralSensitivity',
];

const FEATURE_LABELS: Record<keyof EngineeredFeatures, string> = {
  ageYears: 'Infrastructure Age',
  conditionIndex: 'Observed Structural Condition',
  damageFrequency: 'Historical Damage Frequency',
  maxRecentSeverity: 'Recent Inspection Severity',
  trafficLoadIndex: 'Daily Traffic Load',
  heavyVehicleRatio: 'Heavy Axle Vehicle Share',
  rainfallExposureIndex: 'Cumulative Rainfall Exposure',
  floodRiskIndex: 'Flood & Waterlogging Exposure',
  yearsSinceMaintenance: 'Time Since Last Maintenance',
  structuralSensitivity: 'Asset Category Vulnerability',
};

interface TrainingSample {
  features: EngineeredFeatures;
  target: number;
}

interface TreeNode {
  featureIndex?: number;
  threshold?: number;
  left?: TreeNode;
  right?: TreeNode;
  value?: number;
}

function mulberry32(seed: number) {
  let a = seed;
  return function () {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function featuresToVector(f: EngineeredFeatures): number[] {
  return FEATURE_KEYS.map((k) => f[k]);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function getRiskCategory(score: number): 'low' | 'moderate' | 'high' | 'critical' {
  if (score >= 75) return 'critical';
  if (score >= 50) return 'high';
  if (score >= 25) return 'moderate';
  return 'low';
}

function computeBaselineDeterioration(f: EngineeredFeatures): number {
  const ageNorm = clamp(f.ageYears / 45, 0, 1);
  const maintNorm = clamp(f.yearsSinceMaintenance / 10, 0, 1);
  const trafficNorm = clamp(f.trafficLoadIndex, 0, 1);
  const rainNorm = clamp(f.rainfallExposureIndex, 0, 1);
  const raw =
    100 *
    (0.28 * f.conditionIndex +
      0.20 * f.maxRecentSeverity +
      0.13 * maintNorm +
      0.12 * ageNorm +
      0.07 * clamp(f.damageFrequency / 2.2, 0, 1) +
      0.07 * trafficNorm +
      0.04 * f.heavyVehicleRatio +
      0.04 * rainNorm +
      0.03 * f.floodRiskIndex +
      0.02 * f.structuralSensitivity);
  return clamp(Number(raw.toFixed(2)), 2, 98);
}

// Deterministic synthetic civil deterioration dataset (320 samples) used because
// verified national failure-event ground truth labels are not bundled.
function generateSyntheticTrainingCorpus(): TrainingSample[] {
  const rng = mulberry32(20260412);
  const samples: TrainingSample[] = [];
  for (let i = 0; i < 320; i++) {
    const ageYears = Math.round(rng() * 55);
    const conditionIndex = [0.05, 0.25, 0.5, 0.78, 0.95][
      Math.floor(rng() * 5)
    ];
    const damageFrequency = Number((rng() * 2.2).toFixed(2));
    const maxRecentSeverity = [0.1, 0.35, 0.68, 0.95][Math.floor(rng() * 4)];
    const trafficLoadIndex = Number(rng().toFixed(2));
    const heavyVehicleRatio = Number((0.05 + rng() * 0.45).toFixed(2));
    const rainfallExposureIndex = Number(rng().toFixed(2));
    const floodRiskIndex = Number((rng() * 0.9).toFixed(2));
    const yearsSinceMaintenance = Number((rng() * Math.min(ageYears + 1, 15)).toFixed(1));
    const structuralSensitivity = [0.45, 0.8, 0.65][Math.floor(rng() * 3)];

    const features: EngineeredFeatures = {
      ageYears,
      conditionIndex,
      damageFrequency,
      maxRecentSeverity,
      trafficLoadIndex,
      heavyVehicleRatio,
      rainfallExposureIndex,
      floodRiskIndex,
      yearsSinceMaintenance,
      structuralSensitivity,
    };

    // Non-linear physical interaction effects (e.g. heavy axles * poor drainage * age)
    const base = computeBaselineDeterioration(features);
    const interaction =
      9.5 * rainfallExposureIndex * floodRiskIndex * structuralSensitivity +
      7.5 * trafficLoadIndex * heavyVehicleRatio * conditionIndex +
      5.5 * Math.max(0, (yearsSinceMaintenance - 4) / 10) * maxRecentSeverity;
    const noise = (rng() - 0.5) * 4.0;
    const target = clamp(
      Number((base * 0.96 + interaction * 1.15 + noise).toFixed(2)),
      4,
      98,
    );

    samples.push({ features, target });
  }
  return samples;
}

function buildCartTree(
  rows: Array<{ vec: number[]; y: number }>,
  depth: number,
  maxDepth: number,
  minSamplesLeaf: number,
  featureSubsetIndices: number[],
): TreeNode {
  const n = rows.length;
  const mean = rows.reduce((s, r) => s + r.y, 0) / Math.max(1, n);
  if (depth >= maxDepth || n <= minSamplesLeaf * 2) {
    return { value: mean };
  }

  let bestFeature = -1;
  let bestThreshold = 0;
  let bestLoss = Infinity;
  let bestLeft: Array<{ vec: number[]; y: number }> = [];
  let bestRight: Array<{ vec: number[]; y: number }> = [];

  for (const fIdx of featureSubsetIndices) {
    const vals = Array.from(new Set(rows.map((r) => r.vec[fIdx]))).sort(
      (a, b) => a - b,
    );
    if (vals.length < 2) continue;

    // Sample up to 10 candidate split thresholds for fast deterministic training
    const step = Math.max(1, Math.floor(vals.length / 10));
    for (let i = 0; i < vals.length - 1; i += step) {
      const thresh = (vals[i] + vals[i + 1]) / 2;
      const left: Array<{ vec: number[]; y: number }> = [];
      const right: Array<{ vec: number[]; y: number }> = [];
      for (const r of rows) {
        if (r.vec[fIdx] <= thresh) left.push(r);
        else right.push(r);
      }
      if (left.length < minSamplesLeaf || right.length < minSamplesLeaf) continue;

      const lMean = left.reduce((s, r) => s + r.y, 0) / left.length;
      const rMean = right.reduce((s, r) => s + r.y, 0) / right.length;
      let sse = 0;
      for (const r of left) sse += (r.y - lMean) ** 2;
      for (const r of right) sse += (r.y - rMean) ** 2;

      if (sse < bestLoss) {
        bestLoss = sse;
        bestFeature = fIdx;
        bestThreshold = thresh;
        bestLeft = left;
        bestRight = right;
      }
    }
  }

  if (bestFeature === -1) {
    return { value: mean };
  }

  return {
    featureIndex: bestFeature,
    threshold: bestThreshold,
    left: buildCartTree(
      bestLeft,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featureSubsetIndices,
    ),
    right: buildCartTree(
      bestRight,
      depth + 1,
      maxDepth,
      minSamplesLeaf,
      featureSubsetIndices,
    ),
  };
}

function predictTree(node: TreeNode, vec: number[]): number {
  if (node.value !== undefined) return node.value;
  if (
    node.featureIndex !== undefined &&
    node.threshold !== undefined &&
    node.left &&
    node.right
  ) {
    return vec[node.featureIndex] <= node.threshold
      ? predictTree(node.left, vec)
      : predictTree(node.right, vec);
  }
  return 45;
}

class InfraRiskEnsemble {
  private rfTrees: TreeNode[] = [];
  private gbdtTrees: TreeNode[] = [];
  private gbdtBasePrediction = 45;
  private gbdtLearningRate = 0.16;
  private featureMeans: EngineeredFeatures;
  public metrics: ModelMetricRow[] = [];

  constructor() {
    const corpus = generateSyntheticTrainingCorpus();
    const splitIdx = Math.floor(corpus.length * 0.8);
    const trainSet = corpus.slice(0, splitIdx);
    const testSet = corpus.slice(splitIdx);

    // Compute corpus baseline feature means for SHAP-style marginal attribution
    const sums: Record<keyof EngineeredFeatures, number> = {
      ageYears: 0,
      conditionIndex: 0,
      damageFrequency: 0,
      maxRecentSeverity: 0,
      trafficLoadIndex: 0,
      heavyVehicleRatio: 0,
      rainfallExposureIndex: 0,
      floodRiskIndex: 0,
      yearsSinceMaintenance: 0,
      structuralSensitivity: 0,
    };
    for (const s of trainSet) {
      for (const k of FEATURE_KEYS) {
        sums[k] += s.features[k];
      }
    }
    this.featureMeans = { ...sums };
    for (const k of FEATURE_KEYS) {
      this.featureMeans[k] = Number((sums[k] / trainSet.length).toFixed(3));
    }

    const trainRows = trainSet.map((s) => ({
      vec: featuresToVector(s.features),
      y: s.target,
    }));

    // 1. Train Random Forest (16 bootstrap trees, 5 random features per tree)
    const rng = mulberry32(99173);
    for (let t = 0; t < 16; t++) {
      const boot: Array<{ vec: number[]; y: number }> = [];
      for (let i = 0; i < trainRows.length; i++) {
        boot.push(trainRows[Math.floor(rng() * trainRows.length)]);
      }
      const indices = Array.from({ length: FEATURE_KEYS.length }, (_, idx) => idx)
        .sort(() => rng() - 0.5)
        .slice(0, 6);
      this.rfTrees.push(buildCartTree(boot, 0, 5, 4, indices));
    }

    // 2. Train Gradient Boosted Decision Trees (XGBoost-style additive stage-wise trees)
    this.gbdtBasePrediction =
      trainRows.reduce((acc, r) => acc + r.y, 0) / trainRows.length;
    const residuals = trainRows.map((r) => r.y - this.gbdtBasePrediction);
    const allIndices = Array.from({ length: FEATURE_KEYS.length }, (_, idx) => idx);

    for (let stage = 0; stage < 24; stage++) {
      const stageRows = trainRows.map((r, i) => ({
        vec: r.vec,
        y: residuals[i],
      }));
      const tree = buildCartTree(stageRows, 0, 3, 5, allIndices);
      this.gbdtTrees.push(tree);
      for (let i = 0; i < trainRows.length; i++) {
        residuals[i] -= this.gbdtLearningRate * predictTree(tree, trainRows[i].vec);
      }
    }

    // 3. Evaluate all models honestly on 20% hold-out synthetic validation split
    this.metrics = [
      this.evaluateModel(
        'Gradient Boosted Trees (XGBoost-style)',
        'Additive GBDT (24 stages, lr=0.16)',
        testSet,
        (f) => this.predictGBDT(f),
      ),
      this.evaluateModel(
        'Random Forest Regressor',
        'Bagged CART Ensemble (16 trees)',
        testSet,
        (f) => this.predictRF(f),
      ),
      this.evaluateModel(
        'Civil Engineering Baseline',
        'Weighted Multi-Factor Deterioration Index',
        testSet,
        (f) => computeBaselineDeterioration(f),
      ),
    ];
  }

  private evaluateModel(
    modelName: string,
    algorithm: string,
    testSet: TrainingSample[],
    predictor: (f: EngineeredFeatures) => number,
  ): ModelMetricRow {
    const preds = testSet.map((s) => predictor(s.features));
    const actuals = testSet.map((s) => s.target);
    const n = testSet.length;

    let sse = 0;
    let sae = 0;
    let tierMatches = 0;
    const meanY = actuals.reduce((a, b) => a + b, 0) / n;
    let sst = 0;

    for (let i = 0; i < n; i++) {
      const err = preds[i] - actuals[i];
      sse += err * err;
      sae += Math.abs(err);
      sst += (actuals[i] - meanY) ** 2;
      if (getRiskCategory(preds[i]) === getRiskCategory(actuals[i])) {
        tierMatches++;
      }
    }

    return {
      modelName,
      algorithm,
      rmse: Number(Math.sqrt(sse / n).toFixed(2)),
      mae: Number((sae / n).toFixed(2)),
      r2: Number((1 - sse / Math.max(1e-6, sst)).toFixed(3)),
      tierAccuracy: Number(((tierMatches / n) * 100).toFixed(1)),
      datasetNote: 'Hold-out split (n=64) from synthetic civil deterioration corpus',
    };
  }

  public predictRF(f: EngineeredFeatures): number {
    const vec = featuresToVector(f);
    const avg =
      this.rfTrees.reduce((sum, tree) => sum + predictTree(tree, vec), 0) /
      this.rfTrees.length;
    return clamp(Number(avg.toFixed(2)), 2, 98);
  }

  public predictGBDT(f: EngineeredFeatures): number {
    const vec = featuresToVector(f);
    let score = this.gbdtBasePrediction;
    for (const tree of this.gbdtTrees) {
      score += this.gbdtLearningRate * predictTree(tree, vec);
    }
    return clamp(Number(score.toFixed(2)), 2, 98);
  }

  public predictCombined(f: EngineeredFeatures): {
    riskScore: number;
    rfScore: number;
    gbdtScore: number;
    baselineScore: number;
  } {
    const rfScore = this.predictRF(f);
    const gbdtScore = this.predictGBDT(f);
    const baselineScore = computeBaselineDeterioration(f);
    const blended = 0.45 * gbdtScore + 0.35 * rfScore + 0.2 * baselineScore;
    return {
      riskScore: clamp(Number(blended.toFixed(1)), 2, 98),
      rfScore,
      gbdtScore,
      baselineScore,
    };
  }

  public explainFeatures(f: EngineeredFeatures): ContributingFactor[] {
    const baseMeanScore = this.predictCombined(this.featureMeans).riskScore;
    const factors: ContributingFactor[] = [];

    for (const key of FEATURE_KEYS) {
      // Marginal perturbation from mean to observed value
      const perturbed: EngineeredFeatures = {
        ...this.featureMeans,
        [key]: f[key],
      };
      const perturbedScore = this.predictCombined(perturbed).riskScore;
      const delta = Number((perturbedScore - baseMeanScore).toFixed(1));
      const formattedVal = formatFeatureValue(key, f[key]);

      factors.push({
        feature: key,
        label: FEATURE_LABELS[key],
        value: formattedVal,
        impact: Math.abs(delta),
        direction: delta >= 0 ? 'increases' : 'reduces',
        description: buildFactorDescription(key, f[key], delta),
      });
    }

    return factors.sort((a, b) => b.impact - a.impact);
  }
}

function formatFeatureValue(key: keyof EngineeredFeatures, val: number): string {
  switch (key) {
    case 'ageYears':
      return `${Math.round(val)} yrs`;
    case 'yearsSinceMaintenance':
      return `${val.toFixed(1)} yrs`;
    case 'damageFrequency':
      return `${val.toFixed(2)} incidents/yr`;
    case 'heavyVehicleRatio':
      return `${Math.round(val * 100)}% heavy vehicles`;
    case 'conditionIndex':
    case 'maxRecentSeverity':
    case 'trafficLoadIndex':
    case 'rainfallExposureIndex':
    case 'floodRiskIndex':
    case 'structuralSensitivity':
      return `${Math.round(val * 100)}% index`;
    default:
      return String(val);
  }
}

function buildFactorDescription(
  key: keyof EngineeredFeatures,
  val: number,
  delta: number,
): string {
  if (delta >= 0) {
    switch (key) {
      case 'conditionIndex':
        return `Condition index (${Math.round(val * 100)}%) indicates visible surface or structural wear increasing deterioration potential.`;
      case 'maxRecentSeverity':
        return `Recent inspection findings carry elevated severity weight.`;
      case 'yearsSinceMaintenance':
        return `${val.toFixed(1)} years elapsed since documented maintenance increases cumulative fatigue.`;
      case 'rainfallExposureIndex':
        return `Heavy regional precipitation exposure accelerates moisture ingress and erosion.`;
      case 'floodRiskIndex':
        return `Elevated flood/waterlogging susceptibility raises sub-base weakening risk.`;
      case 'trafficLoadIndex':
        return `High daily traffic volume places sustained cyclic stress on the structure.`;
      case 'heavyVehicleRatio':
        return `${Math.round(val * 100)}% heavy commercial vehicles intensifies axle fatigue.`;
      case 'ageYears':
        return `Asset age (${Math.round(val)} years) contributes to material aging.`;
      case 'damageFrequency':
        return `Repeated defect reports (${val.toFixed(2)}/yr) signal recurring distress.`;
      default:
        return `Asset category structural sensitivity elevates monitoring priority.`;
    }
  } else {
    switch (key) {
      case 'conditionIndex':
        return `Favorable current structural condition (${Math.round(val * 100)}% distress) lowers immediate risk.`;
      case 'yearsSinceMaintenance':
        return `Recent maintenance (${val.toFixed(1)} yrs ago) mitigates near-term deterioration.`;
      case 'maxRecentSeverity':
        return `Recent inspections recorded low defect severity.`;
      case 'rainfallExposureIndex':
        return `Moderate or dry rainfall exposure limits water-driven erosion.`;
      case 'trafficLoadIndex':
        return `Lower traffic volume reduces cyclic loading stress.`;
      default:
        return `Factor sits below corpus distress baseline, reducing aggregate risk.`;
    }
  }
}

let _engineInstance: InfraRiskEnsemble | null = null;
export function getRiskEngine(): InfraRiskEnsemble {
  if (!_engineInstance) {
    _engineInstance = new InfraRiskEnsemble();
  }
  return _engineInstance;
}

export function engineerFeatures(input: AssetFeatureInput): {
  features: EngineeredFeatures;
  missingDataWarnings: string[];
} {
  const currentYear = new Date().getFullYear();
  const warnings: string[] = [];

  const ageYears = clamp(currentYear - input.constructionYear, 0, 100);

  const conditionMap: Record<string, number> = {
    excellent: 0.06,
    good: 0.24,
    fair: 0.5,
    poor: 0.78,
    critical: 0.96,
  };
  const conditionIndex = conditionMap[input.currentCondition] ?? 0.5;

  const severityMap: Record<string, number> = {
    low: 0.18,
    moderate: 0.45,
    high: 0.74,
    critical: 0.96,
  };

  let maxRecentSeverity = 0.2;
  let distressCount = 0;
  if (input.inspections.length === 0) {
    warnings.push(
      'No field inspection records logged yet; severity estimated from current condition rating.',
    );
    maxRecentSeverity = conditionIndex * 0.8;
  } else {
    const sorted = [...input.inspections].sort((a, b) =>
      b.inspectionDate.localeCompare(a.inspectionDate),
    );
    maxRecentSeverity = severityMap[sorted[0].severity] ?? 0.4;
    distressCount = input.inspections.filter(
      (i) => i.severity !== 'low',
    ).length;
  }

  const damageFrequency = Number(
    clamp(distressCount / Math.max(1, Math.min(ageYears, 5)), 0, 3).toFixed(2),
  );

  // Traffic features
  let adt = input.estimatedDailyUsage;
  let heavyPct = 15;
  if (input.trafficRecords.length > 0) {
    const latestTraffic = input.trafficRecords[0];
    adt = latestTraffic.averageDailyTraffic;
    heavyPct = latestTraffic.heavyVehiclePercentage;
  } else {
    warnings.push(
      'Missing dedicated traffic census records; using registry estimated daily usage.',
    );
  }
  const trafficLoadIndex = Number(clamp(adt / 45000, 0.05, 1).toFixed(3));
  const heavyVehicleRatio = Number(clamp(heavyPct / 100, 0.02, 0.65).toFixed(3));

  // Environmental features
  let rainfallExposureIndex = 0.35;
  let floodRiskIndex = 0.22;
  if (input.environmentalRecords.length > 0) {
    const avgRain =
      input.environmentalRecords.reduce((s, r) => s + r.rainfall, 0) /
      input.environmentalRecords.length;
    const maxFlood = Math.max(
      ...input.environmentalRecords.map((r) => r.floodExposureIndex),
    );
    rainfallExposureIndex = Number(clamp(avgRain / 280, 0.05, 1).toFixed(3));
    floodRiskIndex = Number(clamp(maxFlood, 0.05, 1).toFixed(3));
  } else {
    warnings.push(
      'No weather/rainfall observations linked; using regional baseline precipitation.',
    );
  }

  let yearsSinceMaintenance = Math.min(ageYears, 8);
  if (input.lastMaintenanceDate) {
    const mDate = new Date(input.lastMaintenanceDate);
    if (!Number.isNaN(mDate.getTime())) {
      yearsSinceMaintenance = clamp(
        (Date.now() - mDate.getTime()) / (1000 * 60 * 60 * 24 * 365.25),
        0,
        30,
      );
    }
  } else {
    warnings.push('No prior maintenance date recorded; assuming unmaintained interval.');
  }

  const sensitivityMap: Record<string, number> = {
    road: 0.48,
    culvert: 0.68,
    bridge: 0.82,
  };
  const structuralSensitivity = sensitivityMap[input.assetType] ?? 0.55;

  return {
    features: {
      ageYears,
      conditionIndex,
      damageFrequency,
      maxRecentSeverity,
      trafficLoadIndex,
      heavyVehicleRatio,
      rainfallExposureIndex,
      floodRiskIndex,
      yearsSinceMaintenance: Number(yearsSinceMaintenance.toFixed(1)),
      structuralSensitivity,
    },
    missingDataWarnings: warnings,
  };
}

export function predictAssetRisk(input: AssetFeatureInput): RiskPredictionOutput {
  const engine = getRiskEngine();
  const { features, missingDataWarnings } = engineerFeatures(input);
  const { riskScore, rfScore, gbdtScore, baselineScore } =
    engine.predictCombined(features);
  const riskCategory = getRiskCategory(riskScore);
  const contributingFactors = engine.explainFeatures(features);

  const topDrivers = contributingFactors
    .filter((f) => f.direction === 'increases')
    .slice(0, 2)
    .map((f) => f.label.toLowerCase());

  let recommendedUrgency = 'Routine annual monitoring';
  let recommendedAction = 'Routine monitoring';
  if (riskCategory === 'critical') {
    recommendedUrgency = 'Urgent engineering review within 72 hours';
    recommendedAction = 'Urgent engineering review';
  } else if (riskCategory === 'high') {
    recommendedUrgency = 'Detailed field & structural audit within 14 days';
    recommendedAction = 'Schedule detailed inspection';
  } else if (riskCategory === 'moderate') {
    recommendedUrgency = 'Preventive maintenance window within 45–60 days';
    recommendedAction = 'Preventive maintenance';
  }

  const driverPhrase =
    topDrivers.length > 0
      ? `Primary risk drivers are ${topDrivers.join(' and ')}.`
      : 'All structural and environmental indicators remain within nominal bounds.';

  const explanation = `Potential deterioration risk scored at ${riskScore}/100 (${riskCategory.toUpperCase()}). ${driverPhrase} This model estimates relative deterioration priority from historical condition, traffic, and weather factors and does not claim certainty of structural failure.`;

  return {
    riskScore,
    riskCategory,
    rfScore,
    gbdtScore,
    baselineScore,
    modelVersion: 'InfraRisk-GBDT-RF-v1.1-Calibrated',
    datasetSource:
      'Combined Asset Registry + Field Inspections + Synthetic Engineering Calibration Corpus',
    isSyntheticTrained: true,
    recommendedUrgency,
    recommendedAction,
    explanation,
    contributingFactors,
    engineeredFeatures: features,
    missingDataWarnings,
  };
}

export interface CustomSimulationInput {
  assetType: 'road' | 'bridge' | 'culvert';
  ageYears: number;
  currentCondition: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  recentSeverity: 'low' | 'moderate' | 'high' | 'critical';
  dailyTraffic: number;
  heavyVehiclePct: number;
  rainfallMm: number;
  floodExposureIndex: number;
  yearsSinceMaintenance: number;
}

export function simulateCustomRisk(
  sim: CustomSimulationInput,
): RiskPredictionOutput {
  const currentYear = new Date().getFullYear();
  const maintDate = new Date(
    Date.now() - Math.max(0, sim.yearsSinceMaintenance) * 365.25 * 86400000,
  )
    .toISOString()
    .slice(0, 10);

  return predictAssetRisk({
    assetType: sim.assetType,
    constructionYear: Math.round(currentYear - sim.ageYears),
    currentCondition: sim.currentCondition,
    trafficExposure:
      sim.dailyTraffic > 35000
        ? 'severe'
        : sim.dailyTraffic > 20000
          ? 'high'
          : sim.dailyTraffic > 8000
            ? 'moderate'
            : 'low',
    estimatedDailyUsage: sim.dailyTraffic,
    lastMaintenanceDate: maintDate,
    lastInspectionDate: new Date().toISOString().slice(0, 10),
    importanceScore: 8,
    inspections: [
      {
        severity: sim.recentSeverity,
        inspectionDate: new Date().toISOString().slice(0, 10),
        damageCategory: 'Simulated Field Condition',
      },
    ],
    environmentalRecords: [
      {
        rainfall: sim.rainfallMm,
        temperature: 33,
        floodExposureIndex: sim.floodExposureIndex,
        observationDate: new Date().toISOString().slice(0, 10),
      },
    ],
    trafficRecords: [
      {
        averageDailyTraffic: sim.dailyTraffic,
        heavyVehiclePercentage: sim.heavyVehiclePct,
      },
    ],
  });
}
