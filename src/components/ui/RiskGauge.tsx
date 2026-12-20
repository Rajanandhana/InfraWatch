import { RISK_COLORS } from '../../utils/api.ts';

interface RiskGaugeProps {
  score: number;
  category: string;
  size?: number;
}

export function RiskGauge({ score, category, size = 148 }: RiskGaugeProps) {
  const normalized = Math.max(0, Math.min(100, score));
  const strokeWidth = 11;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (normalized / 100) * circumference;
  const palette = RISK_COLORS[category] ?? RISK_COLORS.low;

  return (
    <div className="relative inline-flex flex-col items-center justify-center">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#E2E8F0"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={palette.hex}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500 ease-out"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-3xl font-bold text-[#142C45] tabular-nums leading-none">
          {Math.round(normalized)}
        </span>
        <span className="text-[11px] text-slate-500 mt-1 font-medium">
          / 100 Risk Index
        </span>
        <span className={`text-xs font-semibold mt-1 ${palette.text}`}>
          {palette.label}
        </span>
      </div>
    </div>
  );
}
