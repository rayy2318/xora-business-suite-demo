import React, { useState } from 'react';
import { SalesChartPoint } from '../../services/dashboardService';
import { formatIDR } from '../../utils/format';

export function SalesChart({ data }: { data: SalesChartPoint[] }) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!data.length) {
    return (
      <div className="empty-state">
        <p>Belum ada data penjualan pada periode ini.</p>
      </div>
    );
  }

  const maxVal = Math.max(
    100000,
    ...data.map((d) => Math.max(d.sales, d.expenses))
  );
  const chartHeight = 200;
  const barGroupWidth = 100 / data.length;

  const activePoint = hoveredIndex !== null ? data[hoveredIndex] : null;

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, fontSize: 12 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: '#2563eb',
                display: 'inline-block',
              }}
            />
            Penjualan
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <span
              style={{
                width: 10,
                height: 10,
                borderRadius: 2,
                background: '#94a3b8',
                display: 'inline-block',
              }}
            />
            Pengeluaran
          </span>
        </div>
        <div style={{ fontSize: 12, color: 'var(--text-secondary)', minHeight: 18 }}>
          {activePoint ? (
            <span>
              <strong>{activePoint.label}</strong>: Penjualan{' '}
              <strong>{formatIDR(activePoint.sales)}</strong> ({activePoint.orderCount}{' '}
              pesanan) • Pengeluaran {formatIDR(activePoint.expenses)}
            </span>
          ) : (
            <span className="text-muted">Arahkan kursor pada batang grafik untuk detail</span>
          )}
        </div>
      </div>

      <div style={{ width: '100%', overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 640 ${chartHeight + 36}`}
          style={{ width: '100%', minWidth: 420, height: 'auto', display: 'block' }}
          role="img"
          aria-label="Grafik Penjualan dan Pengeluaran"
        >
          {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
            const y = chartHeight - ratio * (chartHeight - 16) + 8;
            return (
              <g key={idx}>
                <line
                  x1="0"
                  y1={y}
                  x2="640"
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                  strokeWidth="1"
                />
              </g>
            );
          })}

          {data.map((point, idx) => {
            const slotWidth = 640 / data.length;
            const centerX = idx * slotWidth + slotWidth / 2;
            const barW = Math.min(18, Math.max(8, slotWidth * 0.28));
            const salesH = Math.max(
              point.sales > 0 ? 4 : 0,
              (point.sales / maxVal) * (chartHeight - 24)
            );
            const expH = Math.max(
              point.expenses > 0 ? 4 : 0,
              (point.expenses / maxVal) * (chartHeight - 24)
            );
            const isHovered = hoveredIndex === idx;

            return (
              <g
                key={point.dateKey}
                onMouseEnter={() => setHoveredIndex(idx)}
                onMouseLeave={() => setHoveredIndex(null)}
                style={{ cursor: 'pointer' }}
              >
                <rect
                  x={idx * slotWidth}
                  y={0}
                  width={slotWidth}
                  height={chartHeight + 28}
                  fill={isHovered ? 'rgba(37, 99, 235, 0.05)' : 'transparent'}
                  rx="4"
                />
                {/* Sales bar */}
                <rect
                  x={centerX - barW - 1}
                  y={chartHeight + 8 - salesH}
                  width={barW}
                  height={salesH}
                  rx="3"
                  fill={isHovered ? '#1d4ed8' : '#2563eb'}
                />
                {/* Expense bar */}
                <rect
                  x={centerX + 1}
                  y={chartHeight + 8 - expH}
                  width={barW}
                  height={expH}
                  rx="3"
                  fill={isHovered ? '#64748b' : '#cbd5e1'}
                />
                {/* X-axis label */}
                <text
                  x={centerX}
                  y={chartHeight + 26}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill={isHovered ? '#0f172a' : '#64748b'}
                  fontWeight={isHovered ? '600' : '400'}
                >
                  {data.length > 10 && idx % 2 === 1 ? '' : point.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <div style={{ display: 'none' }}>{barGroupWidth}</div>
    </div>
  );
}
