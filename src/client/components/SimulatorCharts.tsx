import React, { useMemo, useState } from 'react';
import {
  generateQuantityCurve,
  type QuantityCurvePoint,
  type SimulatorResult,
  type SimulatorState
} from '@shared/calculation/simulator';

interface SimulatorChartsProps {
  simState: SimulatorState;
  result: SimulatorResult;
}

function fmtDe(val: number, decimals = 2): string {
  return val.toLocaleString('de-DE', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

function buildSvgPath<T>(items: T[], getX: (p: T) => number, getY: (p: T) => number): string {
  if (items.length === 0) return '';
  return items
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'}${getX(p).toFixed(1)} ${getY(p).toFixed(1)}`)
    .join(' ');
}

export const SimulatorCharts: React.FC<SimulatorChartsProps> = ({ simState, result }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const qtyCurve = useMemo(() => generateQuantityCurve(simState), [simState]);

  const W = 640;
  const H = 260;
  const padL = 54;
  const padR = 20;
  const padT = 18;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const pts = qtyCurve.points;
  const minX = pts[0]?.n ?? 1;
  const maxX = pts[pts.length - 1]?.n ?? 100;
  const sortedCosts = [...pts].map((p) => p.stueckkosten).sort((a, b) => a - b);
  const p92 =
    sortedCosts[Math.min(sortedCosts.length - 1, Math.floor(sortedCosts.length * 0.92))] ?? 1;
  const maxY = Math.max(0.2, p92 * 1.15, qtyCurve.vkNetto * 1.25, result.stueckkosten * 1.15);

  const mapQtyX = (n: number) => padL + ((n - minX) / Math.max(1, maxX - minX)) * plotW;
  const mapQtyY = (v: number) =>
    padT + plotH - (Math.min(maxY, Math.max(0, v)) / maxY) * plotH;

  const hoveredQtyPoint: QuantityCurvePoint | null =
    hoverIdx !== null && pts[hoverIdx] ? pts[hoverIdx] : null;

  const handleQtyPointerMove = (e: React.PointerEvent<SVGRectElement>) => {
    if (pts.length === 0) return;
    const rect = e.currentTarget.ownerSVGElement?.getBoundingClientRect();
    if (!rect) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * W;
    let nearest = 0;
    for (let i = 1; i < pts.length; i++) {
      if (Math.abs(mapQtyX(pts[i].n) - svgX) < Math.abs(mapQtyX(pts[nearest].n) - svgX)) {
        nearest = i;
      }
    }
    setHoverIdx(nearest);
  };

  return (
    <section className="bg-white border border-[#DCE6F2] rounded-2xl p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-editorial text-base text-[#0B2A5B]">Kosten &amp; Menge</h2>
        <span className="text-[11px] text-[#4A5A70]">
          Wie sich deine Kosten bei größerer Stückzahl verändern
        </span>
      </div>

      <div className="space-y-3">
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#DCE6F2] font-medium text-[#0B2A5B]">
            <i className="w-5 h-1.5 rounded-full bg-[#0B2A5B] inline-block" />
            <span>Kosten pro Stück</span>
          </span>
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#DCE6F2] font-medium text-[#0B2A5B]">
            <i className="w-5 h-1.5 rounded-full bg-[#0097B2] inline-block" />
            <span>Zutaten / Stk</span>
          </span>
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#DCE6F2] font-medium text-[#0B2A5B]">
            <i className="w-5 h-1.5 rounded-full bg-[#7C3AED] inline-block" />
            <span>Arbeitszeit / Stk</span>
          </span>
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#DCE6F2] font-medium text-[#0B2A5B]">
            <i className="w-5 h-1.5 rounded-full bg-[#D97706] inline-block" />
            <span>Ofen / Stk</span>
          </span>
          <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#F5F8FC] border border-[#DCE6F2] font-medium text-[#0B2A5B]">
            <i className="w-5 h-0 border-t-[3px] border-dashed border-[#059669] inline-block" />
            <span>Verkaufspreis Netto</span>
          </span>
        </div>

        <div className="relative">
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-64 overflow-visible">
            {/* Y-Gitter */}
            {[0, 1, 2, 3, 4].map((i) => {
              const val = (maxY * i) / 4;
              const y = mapQtyY(val);
              return (
                <g key={i}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={W - padR}
                    y2={y}
                    stroke={i === 0 ? '#94A3B8' : '#DCE6F2'}
                    strokeWidth="1"
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="10"
                    fill="#4A5A70"
                  >
                    {fmtDe(val, 2)} €
                  </text>
                </g>
              );
            })}

            {/* X-Achse */}
            {[0, 1, 2, 3, 4].map((j) => {
              const nVal = Math.round(minX + ((maxX - minX) * j) / 4);
              const x = padL + (plotW * j) / 4;
              return (
                <text
                  key={j}
                  x={x}
                  y={H - 6}
                  textAnchor="middle"
                  fontSize="10"
                  fill="#4A5A70"
                >
                  {nVal} Stk
                </text>
              );
            })}

            {/* Verkaufspreis-Linie */}
            {qtyCurve.vkNetto <= maxY && (
              <g>
                <line
                  x1={padL}
                  y1={mapQtyY(qtyCurve.vkNetto)}
                  x2={W - padR}
                  y2={mapQtyY(qtyCurve.vkNetto)}
                  stroke="#059669"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
                <text
                  x={W - padR - 4}
                  y={Math.max(padT + 12, mapQtyY(qtyCurve.vkNetto) - 5)}
                  textAnchor="end"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="#059669"
                >
                  Verkauf Netto: {fmtDe(qtyCurve.vkNetto, 2)} €
                </text>
              </g>
            )}

            {/* Kurven */}
            <path
              d={buildSvgPath(pts, (p) => mapQtyX(p.n), (p) => mapQtyY(p.rohstoffProStueck))}
              fill="none"
              stroke="#0097B2"
              strokeWidth="2"
            />
            <path
              d={buildSvgPath(pts, (p) => mapQtyX(p.n), (p) => mapQtyY(p.personalProStueck))}
              fill="none"
              stroke="#7C3AED"
              strokeWidth="2"
            />
            <path
              d={buildSvgPath(pts, (p) => mapQtyX(p.n), (p) => mapQtyY(p.energieProStueck))}
              fill="none"
              stroke="#D97706"
              strokeWidth="2"
            />
            <path
              d={buildSvgPath(pts, (p) => mapQtyX(p.n), (p) => mapQtyY(p.stueckkosten))}
              fill="none"
              stroke="#0B2A5B"
              strokeWidth="2.8"
            />

            {/* Aktueller Punkt */}
            <line
              x1={mapQtyX(qtyCurve.currentN)}
              y1={padT}
              x2={mapQtyX(qtyCurve.currentN)}
              y2={padT + plotH}
              stroke="#0097B2"
              strokeDasharray="2 3"
              opacity="0.6"
            />
            <circle
              cx={mapQtyX(qtyCurve.currentN)}
              cy={mapQtyY(result.stueckkosten)}
              r="5.5"
              fill="#0097B2"
              stroke="#FFFFFF"
              strokeWidth="1.5"
            />

            {/* Hover-Linie */}
            {hoveredQtyPoint && (
              <g>
                <line
                  x1={mapQtyX(hoveredQtyPoint.n)}
                  y1={padT}
                  x2={mapQtyX(hoveredQtyPoint.n)}
                  y2={padT + plotH}
                  stroke="#0B2A5B"
                  strokeDasharray="3 3"
                  strokeWidth="1"
                />
                <circle
                  cx={mapQtyX(hoveredQtyPoint.n)}
                  cy={mapQtyY(hoveredQtyPoint.stueckkosten)}
                  r="4.5"
                  fill="#0B2A5B"
                />
              </g>
            )}

            <rect
              x={padL}
              y={padT}
              width={plotW}
              height={plotH}
              fill="transparent"
              className="cursor-crosshair"
              onPointerMove={handleQtyPointerMove}
              onPointerLeave={() => setHoverIdx(null)}
            />
          </svg>

          {hoveredQtyPoint && (
            <div className="mt-2 rounded-xl bg-[#F0F6FB] border border-[#DCE6F2] px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[#0B2A5B]">
                {hoveredQtyPoint.n} Stück ({hoveredQtyPoint.backgaenge} Backgang/-gänge)
              </span>
              <span>
                Stückkosten: <strong className="text-[#0B2A5B]">{fmtDe(hoveredQtyPoint.stueckkosten, 2)} €</strong>
              </span>
              <span>
                Gewinn gesamt:{' '}
                <strong
                  className={
                    hoveredQtyPoint.gewinn >= 0 ? 'text-[#0D9488]' : 'text-[#DC2626]'
                  }
                >
                  {fmtDe(hoveredQtyPoint.gewinn, 2)} €
                </strong>
              </span>
            </div>
          )}
        </div>

        <p className="text-xs text-[#4A5A70] leading-relaxed">
          {result.breakEvenStueck
            ? `Ab ${result.breakEvenStueck} Stück verdienst du mit diesem Preis Geld – davor sind die festen Kosten höher als der Erlös.`
            : 'Bei diesem Verkaufspreis und diesen Kosten entsteht im geprüften Bereich bis 2.500 Stück noch kein Gewinn.'}
        </p>
      </div>
    </section>
  );
};
