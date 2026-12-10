import React from 'react';
import {Info} from 'lucide-react';

export const SparklineCard: React.FC<{
  title: string;
  value: string;
  subValue?: string;
  points: number[];
  idSuffix: string;
}> = ({title, value, subValue, points, idSuffix}) => {
  const w = 160;
  const h = 62;
  const max = Math.max(...points, 1);
  const min = Math.min(...points, 0);
  const range = max - min || 1;
  const coords = points.map((p, idx) => {
    const x = (idx / Math.max(points.length - 1, 1)) * w;
    const y = h - 10 - ((p - min) / range) * (h - 20);
    return {x, y};
  });

  const pathD = coords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaD = `${pathD} L ${w} ${h} L 0 ${h} Z`;

  return (
    <div className="soft-card overflow-hidden flex flex-col justify-between pt-4">
      <div className="px-4 text-center">
        <div className="text-[11px] font-semibold tracking-wide text-[#7880a0] uppercase">{title}</div>
        <div className="mt-2 text-lg font-bold tabular-nums text-[#1e2547]">{value}</div>
        {subValue && <div className="text-[11px] text-[#8d95b5] tabular-nums">{subValue}</div>}
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-16 mt-2" preserveAspectRatio="none">
        <defs>
          <linearGradient id={`spark-${idSuffix}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5b5fef" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#5b5fef" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        <path d={areaD} fill={`url(#spark-${idSuffix})`} />
        <path d={pathD} fill="none" stroke="#5b5fef" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </div>
  );
};

export const AreaLineChart: React.FC<{
  headlineValue: string;
  points: {label: string; value: number}[];
}> = ({headlineValue, points}) => {
  const w = 320;
  const h = 135;
  const max = Math.max(...points.map((p) => p.value), 10);
  const coords = points.map((p, idx) => ({
    x: 24 + (idx / Math.max(points.length - 1, 1)) * (w - 36),
    y: 18 + (1 - p.value / max) * (h - 36),
    ...p,
  }));

  const pathD = coords.reduce((acc, pt, i, arr) => {
    if (i === 0) return `M ${pt.x} ${pt.y}`;
    const prev = arr[i - 1];
    const cx = (prev.x + pt.x) / 2;
    return `${acc} C ${cx} ${prev.y}, ${cx} ${pt.y}, ${pt.x} ${pt.y}`;
  }, '');

  const areaD =
    coords.length > 0
      ? `${pathD} L ${coords[coords.length - 1].x} ${h - 14} L ${coords[0].x} ${h - 14} Z`
      : '';

  const peak = coords.reduce((best, cur) => (cur.value > best.value ? cur : best), coords[0]);

  return (
    <div className="soft-card p-5">
      <div className="flex items-center justify-between mb-3">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#eef0ff] text-[#5b5fef]">
          <Info className="h-4 w-4" />
        </span>
        <span className="text-lg font-bold tabular-nums text-[#1e2547]">{headlineValue}</span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-36">
        <defs>
          <linearGradient id="main-area-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5b5fef" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#5b5fef" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {coords.map((pt, i) => (
          <line
            key={i}
            x1={pt.x}
            y1={16}
            x2={pt.x}
            y2={h - 14}
            stroke="#e8ebfb"
            strokeWidth="1"
          />
        ))}
        <path d={areaD} fill="url(#main-area-grad)" />
        <path d={pathD} fill="none" stroke="#544ee8" strokeWidth="2.5" strokeLinecap="round" />
        {peak && (
          <circle
            cx={peak.x}
            cy={peak.y}
            r="4.5"
            fill="#1e2547"
            stroke="#ffffff"
            strokeWidth="2"
          />
        )}
      </svg>
      <div className="mt-1 flex justify-between px-4 text-[10px] font-medium text-[#8d95b5] tabular-nums">
        {points.map((p, i) => (
          <span key={i}>{p.label}</span>
        ))}
      </div>
    </div>
  );
};

export const RadialRingGauge: React.FC<{
  title: string;
  subtitle: string;
  centerPrimary: string;
  centerSecondary: string;
  percent: number;
}> = ({title, subtitle, centerPrimary, centerSecondary, percent}) => {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 46;
  const c = 2 * Math.PI * r;
  const dashOffset = c - (clamped / 100) * c;
  const angleRad = ((clamped / 100) * 360 - 90) * (Math.PI / 180);
  const knobX = 60 + r * Math.cos(angleRad);
  const knobY = 60 + r * Math.sin(angleRad);

  return (
    <div className="soft-card p-5 flex flex-col items-center text-center">
      <div className="text-[11px] font-bold tracking-wide text-[#1e2547] uppercase">{title}</div>
      <div className="mt-0.5 text-[10px] font-medium text-[#8d95b5] uppercase">{subtitle}</div>

      <div className="relative mt-4 h-32 w-32 flex items-center justify-center">
        <svg viewBox="0 0 120 120" className="h-full w-full">
          <defs>
            <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7774ff" />
              <stop offset="100%" stopColor="#4640de" />
            </linearGradient>
          </defs>
          <circle cx="60" cy="60" r={r} fill="none" stroke="#e4e7fa" strokeWidth="11" />
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            stroke="url(#ring-grad)"
            strokeWidth="11"
            strokeLinecap="round"
            strokeDasharray={c}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 60 60)"
          />
          <circle
            cx={knobX}
            cy={knobY}
            r="5.5"
            fill="#ffffff"
            stroke="#5b5fef"
            strokeWidth="3"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-bold tabular-nums text-[#1e2547]">{centerPrimary}</span>
          <span className="text-[10px] text-[#8d95b5] tabular-nums">{centerSecondary}</span>
        </div>
      </div>
    </div>
  );
};

export const GradientShopCard: React.FC<{
  title: string;
  codeText: string;
  holderName: string;
  rightLabel: string;
  rightSubLabel: string;
}> = ({title, codeText, holderName, rightLabel, rightSubLabel}) => (
  <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#6d6af8] via-[#544ee8] to-[#3f37c9] p-5 text-white shadow-[0_18px_36px_-10px_rgba(78,71,229,0.5)]">
    <div className="pointer-events-none absolute -left-8 -top-8 h-32 w-32 rounded-full bg-white/10" />
    <div className="pointer-events-none absolute right-2 bottom-2 h-24 w-24 rounded-full border-[10px] border-white/10" />
    <div className="relative z-10 space-y-4">
      <div className="font-mono text-sm sm:text-base font-semibold tracking-wider">{codeText}</div>
      <div className="text-xs text-indigo-100">{title}</div>
      <div className="flex items-end justify-between pt-2">
        <div>
          <div className="text-sm font-semibold">{holderName}</div>
          <div className="text-[11px] text-indigo-200">Verified Shop Account</div>
        </div>
        <div className="text-right tabular-nums">
          <div className="text-sm font-semibold">{rightLabel}</div>
          <div className="text-[11px] text-indigo-200">{rightSubLabel}</div>
        </div>
      </div>
    </div>
  </div>
);

export const SoftSlider: React.FC<{
  label: string;
  valueLabel: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (val: number) => void;
}> = ({label, valueLabel, min, max, step = 1, value, onChange}) => {
  const pct = ((value - min) / Math.max(max - min, 1)) * 100;
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-[#1e2547]">{label}</span>
        <span className="font-bold tabular-nums text-[#1e2547]">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        style={{
          background: `linear-gradient(to right, #544ee8 0%, #544ee8 ${pct}%, #e1e5fb ${pct}%, #e1e5fb 100%)`,
        }}
        className="soft-slider w-full"
      />
    </div>
  );
};
