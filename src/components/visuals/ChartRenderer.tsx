import React, { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import type { ChartSpec } from '../../types/edvanta';

interface ChartRendererProps {
  chartData: ChartSpec;
  title: string;
}

const PALETTE = ['#5B4FE9', '#2563EB', '#059669', '#D97706', '#DC2626', '#0EA5E9'];

export const ChartRenderer: React.FC<ChartRendererProps> = ({ chartData, title }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartInstanceRef = useRef<Chart | null>(null);
  const [showDataTable, setShowDataTable] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (chartInstanceRef.current) {
      chartInstanceRef.current.destroy();
    }

    const isCircular = chartData.chartType === 'pie' || chartData.chartType === 'doughnut';

    chartInstanceRef.current = new Chart(canvas, {
      type: chartData.chartType,
      data: {
        labels: chartData.labels,
        datasets: chartData.datasets.map((ds, idx) => ({
          label: ds.label,
          data: ds.data,
          backgroundColor: isCircular
            ? chartData.labels.map((_, i) => PALETTE[i % PALETTE.length])
            : ds.color || PALETTE[idx % PALETTE.length],
          borderColor: isCircular ? '#FFFFFF' : ds.color || PALETTE[idx % PALETTE.length],
          borderWidth: isCircular ? 2 : 2.5,
          tension: 0.25,
          borderRadius: chartData.chartType === 'bar' ? 6 : 0,
        })),
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            position: 'bottom',
            labels: {
              color: '#111C35',
              boxWidth: 12,
              font: { size: 12 },
            },
          },
          title: {
            display: false,
            text: title,
          },
        },
        scales: isCircular
          ? undefined
          : {
              x: {
                title: {
                  display: Boolean(chartData.xAxisLabel),
                  text: chartData.xAxisLabel || '',
                  color: '#4B556B',
                },
                grid: { color: '#F0EDE6' },
                ticks: { color: '#4B556B', font: { size: 11 } },
              },
              y: {
                beginAtZero: true,
                title: {
                  display: Boolean(chartData.yAxisLabel),
                  text: chartData.yAxisLabel || '',
                  color: '#4B556B',
                },
                grid: { color: '#F0EDE6' },
                ticks: { color: '#4B556B', font: { size: 11 } },
              },
            },
      },
    });

    return () => {
      chartInstanceRef.current?.destroy();
      chartInstanceRef.current = null;
    };
  }, [chartData, title]);

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[#E5E2DA] bg-white p-4">
        <div className="relative h-64 w-full sm:h-72">
          <canvas ref={canvasRef} aria-label={`Statistical chart for ${title}`} />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setShowDataTable((v) => !v)}
          className="min-h-[36px] rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#111C35] hover:border-[#5B4FE9]"
        >
          {showDataTable ? 'Hide Data Table' : 'View Underlying Data'}
        </button>
      </div>

      {showDataTable && (
        <div className="overflow-x-auto rounded-xl border border-[#E5E2DA]">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#E5E2DA] bg-[#FAF9F6]">
                <th className="px-3 py-2 font-semibold text-[#111C35]">
                  {chartData.xAxisLabel || 'Category'}
                </th>
                {chartData.datasets.map((ds, i) => (
                  <th key={i} className="px-3 py-2 font-semibold text-[#111C35]">
                    {ds.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE6]">
              {chartData.labels.map((label, lIdx) => (
                <tr key={lIdx}>
                  <td className="px-3 py-2 font-medium text-[#111C35]">{label}</td>
                  {chartData.datasets.map((ds, dIdx) => (
                    <td key={dIdx} className="px-3 py-2 font-mono-tabular text-[#4B556B]">
                      {ds.data[lIdx]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
