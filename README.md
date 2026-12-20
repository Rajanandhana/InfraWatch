# 🏗️ InfraWatch – AI-Powered Public Infrastructure Intelligence Platform

**Predictive Risk Assessment | GIS Monitoring | Smart Maintenance | Explainable AI**

InfraWatch is a responsive, full-stack public infrastructure intelligence platform designed for government authorities, highway engineers, field inspectors, and data analysts to monitor and assess the condition of **roads, bridges, and culverts**.

The platform combines explainable machine learning, geospatial visualization, field inspections, environmental monitoring, and predictive maintenance planning to help authorities identify potential infrastructure risks and make data-driven maintenance decisions.

## 🚀 Core Features

### 1. Role-Based Access Control (RBAC)
- Super Admin
- Infrastructure Engineer
- Field Inspector
- Data Analyst
- Firebase Authentication with Google OAuth and Email/Password.
- Server-side Firebase token verification.

### 2. PostgreSQL Database & Drizzle ORM

Structured relational database supporting:

- Departments
- Users
- Registration Requests
- Infrastructure Assets
- Inspections
- Environmental Records
- Traffic Records
- Risk Assessments
- Maintenance Tasks
- Notifications
- Activity Logs

### 3. Explainable AI Risk Prediction Engine

Implemented in `src/ml/riskEngine.ts`.

- Gradient Boosted Decision Trees (XGBoost-style GBDT).
- Random Forest Regressor.
- Civil Engineering Baseline.
- 10 engineered prediction features.
- Risk scoring from 0–100.
- RMSE, MAE, R², and Tier Accuracy evaluation metrics.
- SHAP-style marginal feature attributions to explain risk-score contributions.

**Important:** Demonstration and synthetic baseline calibration are distinguished from models validated against real infrastructure failure-event ground truth.

### 4. Field Inspections & AI Vision Assistance
- Category-specific infrastructure defect classification.
- Secure inspection photo uploads.
- Optional Gemini Vision visual screening.
- Manual inspector verification of AI-generated observations.

### 5. Weather & Traffic Monitoring
- Manual environmental and traffic data entry.
- CSV batch import.
- Downloadable CSV templates.
- Missing-data warnings.
- Live Open-Meteo API synchronization.

### 6. Interactive GIS Map
- Leaflet-powered interactive map.
- Risk-colored infrastructure markers.
- Toggleable heatmap visualization.
- District and infrastructure-category filters.
- Map and list view switching.

### 7. Predictive Maintenance Planner
Engineer-reviewed maintenance workflow:

`Pending → Assigned → In Progress → Completed → Verified`

- Maintenance prioritization.
- Task assignment and progress tracking.
- Infrastructure lifecycle monitoring.

### 8. Analytics & Reports
- Interactive analytics dashboards.
- Multi-filter charts.
- Risk assessment summaries.
- Downloadable PDF reports.
- CSV data exports.

## 🛠️ Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Authentication | Firebase Authentication |
| AI / ML | TypeScript ML Risk Engine, Gemini Vision |
| GIS | Leaflet |
| Weather API | Open-Meteo |
| Data Import | CSV |
| Reporting | PDF, CSV |

## 🏛️ System Architecture

```text
Users
  │
  ▼
React + TypeScript Frontend
  │
  ▼
Firebase Authentication
  │
  ▼
Node.js + Express Backend
  │
  ├── Role-Based Access Control
  │
  ├── AI Risk Prediction Engine
  │
  ├── Field Inspection Module
  │
  ├── Weather & Traffic Integration
  │
  ├── GIS Mapping Module
  │
  └── Predictive Maintenance
          │
          ▼
    Drizzle ORM
          │
          ▼
      PostgreSQL
```

## 🎯 Project Objectives

- Identify potentially high-risk infrastructure assets.
- Support proactive infrastructure maintenance.
- Improve inspection and monitoring workflows.
- Visualize infrastructure conditions geographically.
- Provide transparent, explainable risk assessments.
- Help authorities prioritize maintenance resources.

## 🔐 Security

- Firebase-based authentication.
- Server-side authentication token verification.
- Role-based access control.
- Environment-based configuration for sensitive credentials.
- Secure handling of inspection uploads.

**Never commit `.env` files, database credentials, or API keys to GitHub.**

## ⚙️ Installation & Setup

### Prerequisites

- Node.js
- npm
- PostgreSQL database
- Firebase project
- Gemini API key (if using AI Vision features)

### 1. Clone the repository

```bash
git clone https://github.com/YOUR_USERNAME/InfraWatch-AI.git
cd InfraWatch-AI
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root and configure the environment variables required by your application.

Refer to `.env.example` for the actual variable names and configuration format.

### 4. Start the development server

```bash
npm run dev
```

### 5. Build the application

```bash
npm run build
```

## 🌍 Future Enhancements

- Integration with verified government infrastructure datasets.
- Real-world failure-event model validation.
- Satellite imagery-based infrastructure monitoring.
- Advanced geospatial risk forecasting.
- Mobile-friendly field inspection capabilities.
- Automated maintenance alerts.

## ⚠️ Disclaimer

InfraWatch is an infrastructure monitoring and decision-support project. Its risk scores are intended to assist human assessment and prioritization, not replace professional civil engineering inspections or official safety certifications.

## 👨‍💻 Project Information

**Project:** InfraWatch – AI-Powered Public Infrastructure Intelligence Platform

**Domain:** Artificial Intelligence | Machine Learning | Full-Stack Development | GIS

**Application Areas:** Smart Cities, Public Infrastructure, Road Safety, Predictive Maintenance.

---

⭐ If you find this project interesting, consider giving the repository a star!
