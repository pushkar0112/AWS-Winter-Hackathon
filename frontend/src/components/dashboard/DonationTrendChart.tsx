"use client";

import { useMemo, useState } from "react";
import type { DonationTrendPoint } from "@/types";
import { cn } from "@/lib/format";

type SeriesKey = "blankets" | "jackets" | "sweaters";

const series: Array<{ key: SeriesKey; label: string; color: string }> = [
  { key: "blankets", label: "Blankets", color: "#477DA8" },
  { key: "jackets", label: "Jackets", color: "#F2A65A" },
  { key: "sweaters", label: "Sweaters", color: "#2E8F65" },
];

const WIDTH = 720;
const HEIGHT = 268;
const PADDING = { top: 18, right: 18, bottom: 34, left: 46 };

interface DonationTrendChartProps {
  data: DonationTrendPoint[];
  title?: string;
}

export function DonationTrendChart({ data, title }: DonationTrendChartProps) {
  const [visible, setVisible] = useState<Record<SeriesKey, boolean>>({
    blankets: true,
    jackets: true,
    sweaters: true,
  });
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const { maxValue, ticks, xFor, yFor, plotWidth } = useMemo(() => {
    const highest = Math.max(
      1,
      ...data.flatMap((point) => [point.blankets, point.jackets, point.sweaters]),
    );
    const roundedMax = Math.ceil(highest / 100) * 100;
    const innerWidth = WIDTH - PADDING.left - PADDING.right;
    const innerHeight = HEIGHT - PADDING.top - PADDING.bottom;
    const step = data.length > 1 ? innerWidth / (data.length - 1) : 0;

    return {
      maxValue: roundedMax,
      ticks: [0, roundedMax / 4, roundedMax / 2, (roundedMax * 3) / 4, roundedMax],
      xFor: (index: number) => PADDING.left + index * step,
      yFor: (value: number) => PADDING.top + innerHeight - (value / roundedMax) * innerHeight,
      plotWidth: innerWidth,
    };
  }, [data]);

  const pathFor = (key: SeriesKey) =>
    data
      .map((point, index) => `${index === 0 ? "M" : "L"} ${xFor(index)} ${yFor(point[key])}`)
      .join(" ");

  const activePoint = activeIndex !== null ? data[activeIndex] : undefined;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        {title ? <p className="text-xs text-ink-soft">{title}</p> : <span />}
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chart series">
          {series.map((item) => {
            const isOn = visible[item.key];
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={isOn}
                onClick={() => setVisible((state) => ({ ...state, [item.key]: !state[item.key] }))}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition",
                  isOn
                    ? "border-navy-200 bg-white text-navy"
                    : "border-navy-100 bg-navy-50/60 text-ink-soft line-through",
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: isOn ? item.color : "#9DB1C7" }}
                  aria-hidden="true"
                />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full"
          role="img"
          aria-label="Monthly donation volume by item type"
        >
          <defs>
            <linearGradient id="blanketFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#477DA8" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#477DA8" stopOpacity="0" />
            </linearGradient>
          </defs>

          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={PADDING.left}
                x2={PADDING.left + plotWidth}
                y1={yFor(tick)}
                y2={yFor(tick)}
                stroke="#E3EAF1"
                strokeWidth="1"
                strokeDasharray={tick === 0 ? undefined : "3 4"}
              />
              <text
                x={PADDING.left - 10}
                y={yFor(tick) + 3.5}
                textAnchor="end"
                className="fill-ink-soft"
                fontSize="10.5"
              >
                {Math.round(tick)}
              </text>
            </g>
          ))}

          {visible.blankets ? (
            <path
              d={`${pathFor("blankets")} L ${xFor(data.length - 1)} ${yFor(0)} L ${xFor(0)} ${yFor(0)} Z`}
              fill="url(#blanketFill)"
            />
          ) : null}

          {series.map((item) => {
            if (!visible[item.key]) return null;
            return (
              <path
                key={item.key}
                d={pathFor(item.key)}
                fill="none"
                stroke={item.color}
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {data.map((point, index) => (
            <g key={point.label}>
              {series.map((item) =>
                visible[item.key] ? (
                  <circle
                    key={item.key}
                    cx={xFor(index)}
                    cy={yFor(point[item.key])}
                    r={activeIndex === index ? 4 : 2.6}
                    fill="#FFFFFF"
                    stroke={item.color}
                    strokeWidth="2"
                  />
                ) : null,
              )}
              <text
                x={xFor(index)}
                y={HEIGHT - 12}
                textAnchor="middle"
                fontSize="10.5"
                className={cn(activeIndex === index ? "fill-navy font-medium" : "fill-ink-soft")}
              >
                {point.label}
              </text>
              <rect
                x={xFor(index) - plotWidth / Math.max(data.length - 1, 1) / 2}
                y={PADDING.top}
                width={plotWidth / Math.max(data.length - 1, 1)}
                height={HEIGHT - PADDING.top - PADDING.bottom}
                fill="transparent"
                onMouseEnter={() => setActiveIndex(index)}
                onMouseLeave={() => setActiveIndex(null)}
              />
            </g>
          ))}
        </svg>

        {activePoint ? (
          <div
            className="pointer-events-none absolute top-1 hidden -translate-x-1/2 rounded-lg border border-navy-100 bg-white p-3 text-xs shadow-lifted sm:block"
            style={{ left: `${(xFor(activeIndex ?? 0) / WIDTH) * 100}%` }}
          >
            <p className="mb-1.5 font-semibold text-navy">{activePoint.label}</p>
            <ul className="space-y-1">
              {series.map((item) => (
                <li key={item.key} className="flex items-center gap-2 text-ink-muted">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: item.color }} />
                  {item.label}
                  <span className="ml-3 font-medium text-navy">{activePoint[item.key]}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>

      <p className="mt-2 text-[11px] text-ink-soft">
        Units received per month. Sample data for demonstration.
      </p>
    </div>
  );
}
