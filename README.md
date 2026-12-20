# InfraWatch — Public Infrastructure Risk Prediction & Predictive Maintenance

> **Tagline:** Predict Risks. Protect Infrastructure. Prioritize Maintenance.

InfraWatch is a responsive full-stack public infrastructure intelligence platform built for government authorities, highway engineers, field inspectors, and data analysts to monitor **Roads**, **Bridges**, and **Culverts**.

## Core Capabilities

- **Role-Based Access Control (RBAC)**: Supports `Super Admin`, `Infrastructure Engineer`, `Field Inspector`, and `Data Analyst` roles authenticated via Firebase Authentication (Google OAuth + Email/Password) with server-side token verification.
- **PostgreSQL + Drizzle ORM**: Persistent relational schema covering `departments`, `users`, `registration_requests`, `infrastructure_assets`, `inspections`, `environmental_records`, `traffic_records`, `risk_assessments`, `maintenance_tasks`, `notifications`, and `activity_logs`.
- **Explainable ML Risk Prediction Engine (`src/ml/riskEngine.ts`)**:
  - Combines **Gradient Boosted Decision Trees (XGBoost-style GBDT)**, **Random Forest Regressor**, and a **Civil Engineering Baseline** across 10 engineered features.
  - Reports transparent hold-out evaluation metrics (RMSE, MAE, R², Tier Accuracy).
  - Computes SHAP-style marginal feature attributions showing which variables increased or reduced each asset's 0–100 risk score.
  - Explicitly distinguishes demonstration/synthetic baseline calibration from validated failure-event ground truth.
- **Field Inspections & Optional AI Vision Assist**: Category-specific defect taxonomy, secure photo uploads, and optional Gemini Vision visual screening requiring manual inspector verification.
- **Weather & Traffic Exposure**: Manual entry, CSV batch import with downloadable templates, missing-data warnings, and live Open-Meteo API sync.
- **Interactive Geospatial GIS Map**: Leaflet map with risk-colored markers, toggleable heatmap layer, district/category filtering, and map/list toggle.
- **Predictive Maintenance Planner & Lifecycle Tracking**: Engineer-reviewed prioritization queue (`Pending` → `Assigned` → `In Progress` → `Completed` → `Verified`).
- **Analytics & Reports**: Multi-filter charts plus downloadable **PDF** and **CSV** reports.
