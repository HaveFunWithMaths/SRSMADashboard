'use client';

import { useState, useEffect } from 'react';
import { ResponsiveContainer, ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend } from 'recharts';
import { COLORS } from '@/lib/designTokens';
import FullScreenChart from '@/components/FullScreenChart';

interface PerformanceChartProps {
    data: any[];
    subject?: string;
}

const SUBJECT_COLORS = COLORS.subjects;

export default function PerformanceChart({ data, subject }: PerformanceChartProps) {
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        setShowAll(false);
    }, [subject, data]);

    const subjectColor = SUBJECT_COLORS[subject as keyof typeof SUBJECT_COLORS] || SUBJECT_COLORS['default'];
    const chartData = showAll || data.length <= 10 ? data : data.slice(-10);

    const maxTopicLength = Math.max(...chartData.map(d => (d && typeof d.topic === 'string') ? d.topic.length : 0), 10);
    const xAxisHeight = Math.min(Math.max(60, maxTopicLength * 4), 120);

    return (
        <div>
            {data.length > 10 && (
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    marginBottom: '0.75rem',
                    paddingBottom: '0.5rem',
                    borderBottom: '1px solid #f1f5f9'
                }}>
                    <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>
                        {showAll ? `Showing all ${data.length} topics` : `Showing last 10 of ${data.length} topics`}
                    </span>
                    <button
                        type="button"
                        onClick={() => setShowAll(prev => !prev)}
                        style={{
                            padding: '0.3rem 0.65rem',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: subjectColor,
                            backgroundColor: `${subjectColor}15`,
                            border: `1px solid ${subjectColor}40`,
                            borderRadius: '0.375rem',
                            cursor: 'pointer',
                            transition: 'all 0.2s ease',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem'
                        }}
                    >
                        {showAll ? 'Show Last 10' : `Show All (${data.length})`}
                    </button>
                </div>
            )}
            <FullScreenChart height={350}>
                <ResponsiveContainer>
                    <ComposedChart
                        data={chartData}
                        margin={{ top: 15, right: 30, left: 20, bottom: 40 }}
                        style={{ cursor: 'pointer' }}
                        onClick={(state) => {
                            if (state && state.activeLabel) {
                                const topic = state.activeLabel;
                                const event = new CustomEvent('scrollToRow', { detail: { topic } });
                                window.dispatchEvent(event);
                            }
                        }}
                    >
                        <defs>
                            <linearGradient id={`colorScore_${subject}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={subjectColor} stopOpacity={0.25} />
                                <stop offset="95%" stopColor={subjectColor} stopOpacity={0.05} />
                            </linearGradient>
                        </defs>
                        
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                        <XAxis
                            dataKey="topic"
                            tick={{ fontSize: 11, fill: '#64748b', dy: 20, dx: -5 }}
                            tickLine={false}
                            axisLine={{ stroke: '#cbd5e1' }}
                            angle={-45}
                            textAnchor="end"
                            height={xAxisHeight}
                        />
                        <YAxis
                            domain={[0, 100]}
                            tick={{ fontSize: 12, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={{ stroke: '#cbd5e1' }}
                            unit="%"
                        />
                        <Tooltip
                            contentStyle={{ borderRadius: '0.8rem', border: '1px solid #e2e8f0', boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)' }}
                            formatter={(value: any, name: any) => [`${value}%`, name]}
                        />
                        <Legend wrapperStyle={{ paddingTop: '10px' }} />

                       
                        <Area
                            type="monotone"
                            dataKey="percentage"
                            name="Your Score"
                            stroke={subjectColor}
                            strokeWidth={3}
                            fillOpacity={1}
                            fill={`url(#colorScore_${subject})`}
                            activeDot={{ r: 6, strokeWidth: 0, fill: subjectColor }}
                            dot={{ r: 4, fill: subjectColor, strokeWidth: 2 }}
                        />
                        
                        <Line
                            type="monotone"
                            dataKey="topperPercentage"
                            name="Topper"
                            stroke={COLORS.success}
                            strokeWidth={2}
                            strokeDasharray="5 5"
                            dot={{ r: 4, fill: COLORS.success, strokeWidth: 2 }}
                            activeDot={{ r: 6 }}
                        />
                        <Line
                            type="monotone"
                            dataKey="classAveragePercentage"
                            name="Class Average"
                            stroke={COLORS.textMuted || '#94a3b8'}
                            strokeWidth={2}
                            strokeDasharray="5 5"
                            dot={{ r: 4, fill: COLORS.textMuted || '#94a3b8', strokeWidth: 2 }}
                            activeDot={{ r: 6 }}
                        />
                    </ComposedChart>
                </ResponsiveContainer>
            </FullScreenChart>
            <p style={{ textAlign: 'center', fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.5rem', fontStyle: 'italic' }}>
                Click any point to locate and highlight its corresponding row in the Detailed Report table below
            </p>
        </div>
    );
}
