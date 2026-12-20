import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Compass,
  ShieldCheck,
  MapPin,
  Cpu,
  Wrench,
  CloudRain,
  FileBarChart,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import { ResilientImage } from '../components/ui/ResilientImage.tsx';
import { useAuth } from '../context/AuthContext.tsx';

interface PublicOverview {
  totalAssets: number;
  inspectionCount: number;
  riskDistribution: {
    critical: number;
    high: number;
    moderate: number;
    low: number;
  };
  categoryDistribution: {
    roads: number;
    bridges: number;
    culverts: number;
  };
}

export function LandingPage() {
  const { profile } = useAuth();
  const [overview, setOverview] = useState<PublicOverview | null>(null);

  useEffect(() => {
    fetch('/api/public/overview')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setOverview(d);
      })
      .catch(() => {});
  }, []);

  const previewChartData = overview
    ? [
        { name: 'Low', count: overview.riskDistribution.low, color: '#16A34A' },
        {
          name: 'Moderate',
          count: overview.riskDistribution.moderate,
          color: '#D97706',
        },
        { name: 'High', count: overview.riskDistribution.high, color: '#EA580C' },
        {
          name: 'Critical',
          count: overview.riskDistribution.critical,
          color: '#DC2626',
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[#F4F7FA] text-[#142C45]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link
            to="/"
            className="text-lg font-bold tracking-tight text-[#142C45] flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-lg bg-[#142C45] text-white flex items-center justify-center">
              <Compass className="w-4 h-4 text-[#21A69A]" />
            </span>
            <span>InfraWatch</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a
              href="#features"
              className="hover:text-[#142C45] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="hover:text-[#142C45] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#categories"
              className="hover:text-[#142C45] transition-colors whitespace-nowrap shrink-0"
            >
              Categories
            </a>
            <a
              href="#analytics"
              className="hover:text-[#142C45] transition-colors whitespace-nowrap shrink-0"
            >
              Analytics
            </a>
            <a
              href="#about"
              className="hover:text-[#142C45] transition-colors whitespace-nowrap shrink-0"
            >
              About
            </a>
          </nav>

          <div className="shrink-0">
            <Link
              to={profile ? '/app/dashboard' : '/login'}
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold text-white bg-[#142C45] hover:bg-[#1E3F61] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {profile ? 'Open Command Center' : 'Sign In'}
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative bg-[#142C45] text-white overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="lg:col-span-6 flex flex-col justify-center"
          >
            <p className="text-xs font-semibold tracking-wide text-[#21A69A] mb-3">
              Predict Risks · Protect Infrastructure · Prioritize Maintenance
            </p>
            <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] max-w-xl [text-wrap:balance]">
              Smarter Infrastructure. Safer Communities.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
              An AI-powered platform to identify infrastructure risks, predict
              maintenance priorities and support smarter public infrastructure
              decisions.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to={profile ? '/app/dashboard' : '/register'}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-[#21A69A] hover:bg-[#1B8E83] text-white font-semibold text-sm transition-colors whitespace-nowrap"
              >
                Get Started
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-6 py-3 rounded-lg border border-white/25 hover:bg-white/10 text-white font-semibold text-sm transition-colors whitespace-nowrap"
              >
                Sign In
              </Link>
            </div>

            <div className="mt-10 pt-6 border-t border-white/15 grid grid-cols-3 gap-6 max-w-lg">
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {overview?.totalAssets ?? '8'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Monitored Assets
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">
                  {overview?.inspectionCount ?? '9'}
                </p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Field Inspections
                </p>
              </div>
              <div>
                <p className="text-2xl font-bold tabular-nums">3 Tiers</p>
                <p className="text-xs text-slate-300 mt-0.5">
                  Roads, Bridges &amp; Culverts
                </p>
              </div>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.4, delay: 0.08 }}
            className="lg:col-span-6"
          >
            <div className="h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden border border-white/15 relative shadow-xl">
              <ResilientImage
                src="/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg"
                alt="Prestressed concrete highway bridge monitored by InfraWatch"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#0D1E30]/80 via-transparent to-transparent flex items-end p-6">
                <p className="text-xs text-slate-200">
                  Prestressed Concrete Viaduct Monitoring · Multi-Factor
                  Deterioration Risk Scoring
                </p>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section id="features" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="max-w-2xl">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#142C45]">
            Built for Public Works &amp; Civil Engineering Teams
          </h2>
          <p className="mt-2 text-slate-600 text-sm sm:text-base">
            Every workflow connects field observations, environmental loading,
            and explainable machine learning to guide human engineering judgment.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            {
              icon: Cpu,
              title: 'Explainable ML Risk Prediction',
              desc: 'Combines Random Forest, Gradient Boosted Trees, and transparent civil baselines to score 0–100 deterioration risk with clear feature attributions.',
            },
            {
              icon: MapPin,
              title: 'Interactive Geospatial GIS Map',
              desc: 'Visualizes road corridors, bridges, and culverts across districts with color-coded risk markers and density heatmaps.',
            },
            {
              icon: CloudRain,
              title: 'Weather & Traffic Exposure',
              desc: 'Integrates precipitation intensity, flood susceptibility, and heavy-axle traffic census records with CSV import and Open-Meteo sync.',
            },
            {
              icon: ShieldCheck,
              title: 'Field Inspection & Vision Assist',
              desc: 'Captures structured defect reports with photo uploads, optional AI visual screening, and mandatory inspector verification.',
            },
            {
              icon: Wrench,
              title: 'Engineer-Reviewed Maintenance',
              desc: 'Converts risk scores and asset importance into prioritized maintenance queues from assignment through completion verification.',
            },
            {
              icon: FileBarChart,
              title: 'Executive PDF & CSV Reporting',
              desc: 'Generates filtered district analytics, model evaluation benchmarks, and downloadable government briefing reports.',
            },
          ].map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="bg-white rounded-xl border border-slate-200 p-6 hover:border-[#2675C9]/45 hover:shadow-md transition-all"
              >
                <div className="w-10 h-10 rounded-lg bg-[#2675C9]/10 text-[#2675C9] flex items-center justify-center mb-4">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-[#142C45]">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="workflow" className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-[#142C45]">
            How InfraWatch Works
          </h2>
          <div className="mt-10 grid grid-cols-1 md:grid-cols-4 gap-8">
            {[
              {
                step: '01. Register & Inspect',
                text: 'Log roads, bridges, and culverts with coordinates, construction year, and field inspection photographs.',
              },
              {
                step: '02. Ingest Exposure Data',
                text: 'Attach rainfall intensity, flood exposure, and daily heavy-vehicle traffic metrics via CSV or API.',
              },
              {
                step: '03. Score & Explain Risk',
                text: 'Evaluate deterioration potential (0–100) and inspect which engineering variables increased or reduced the score.',
              },
              {
                step: '04. Prioritize & Verify',
                text: 'Engineers review recommendations, assign crews, track repair progress, and verify completion.',
              },
            ].map((item) => (
              <div key={item.step} className="space-y-2">
                <h3 className="text-base font-bold text-[#142C45]">
                  {item.step}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Infrastructure Categories */}
      <section
        id="categories"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16"
      >
        <h2 className="text-2xl sm:text-3xl font-bold text-[#142C45]">
          Monitored Infrastructure Categories
        </h2>
        <p className="mt-2 text-sm sm:text-base text-slate-600">
          Extensible schema initially focused on three core civil asset classes.
        </p>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              title: 'Roads & Highways',
              meta: `${overview?.categoryDistribution.roads ?? 3} active demo corridors · Potholes / Fatigue Cracks / Waterlogging`,
              img: '/src/assets/images/highway_corridor_aerial_1797096166320.jpg',
            },
            {
              title: 'Bridges & Viaducts',
              meta: `${overview?.categoryDistribution.bridges ?? 3} active demo spans · Concrete Cracks / Rebar Corrosion / Deformation`,
              img: '/src/assets/images/hero_bridge_infrastructure_1797096165956.jpg',
            },
            {
              title: 'Culverts & Drainage',
              meta: `${overview?.categoryDistribution.culverts ?? 2} active demo structures · Blockage / Scour Erosion / Obstruction`,
              img: '/src/assets/images/culvert_drainage_structure_1797096167058.jpg',
            },
          ].map((cat) => (
            <div
              key={cat.title}
              className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col hover:border-[#2675C9]/45 hover:shadow-md transition-all"
            >
              <div className="h-52 overflow-hidden">
                <ResilientImage
                  src={cat.img}
                  alt={cat.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5">
                <h3 className="text-base font-bold text-[#142C45]">
                  {cat.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-500 leading-relaxed">
                  {cat.meta}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Live Analytics Preview */}
      <section
        id="analytics"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16"
      >
        <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-2xl font-bold text-[#142C45]">
              Live Risk Distribution Preview
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Connected directly to the PostgreSQL asset registry and machine
              learning baseline. Identifies potential deterioration priority so
              inspection crews focus on highest-exposure corridors first.
            </p>
            <p className="text-xs text-slate-500">
              Note: Initial demonstration assets use synthetic calibration data
              and clearly flagged sample coordinates.
            </p>
            <div className="pt-2">
              <Link
                to="/login"
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#2675C9] hover:underline"
              >
                Sign in to view full interactive GIS map &amp; reports
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 h-64">
            {previewChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={previewChartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                    {previewChartData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                Loading live distribution...
              </div>
            )}
          </div>
        </div>
      </section>

      {/* About InfraWatch */}
      <section id="about" className="bg-white border-t border-slate-200 py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
          <div>
            <h2 className="text-2xl font-bold text-[#142C45]">
              About InfraWatch
            </h2>
            <p className="mt-3 text-sm text-slate-600 leading-relaxed">
              InfraWatch is engineered as a decision-support platform for
              municipal and state public works departments. Rather than claiming
              certainty over structural failure, the platform combines transparent
              ensemble models, geospatial risk visualization, and role-based
              maintenance accountability.
            </p>
          </div>
          <div className="h-56 rounded-xl overflow-hidden border border-slate-200">
            <ResilientImage
              src="/src/assets/images/road_maintenance_crew_1797096167925.jpg"
              alt="Public works crew resurfacing road infrastructure"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Quiet Footer */}
      <footer className="bg-[#142C45] text-slate-300 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-white font-semibold">
            <Compass className="w-4 h-4 text-[#21A69A]" />
            <span>InfraWatch</span>
            <span className="text-slate-400 font-normal">
              · Public Infrastructure Intelligence Platform
            </span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-white">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-white">
              Request Access
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
