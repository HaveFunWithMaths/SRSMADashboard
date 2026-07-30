'use client';

import { useState, useEffect } from 'react';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { COLORS } from '@/lib/designTokens';
import FullScreenChart from '@/components/FullScreenChart';

interface RankTrendChartProps {
    data: any[];
    subject?: string;
}

const SUBJECT_COLORS = COLORS.subjects;

export default function RankTrendChart({ data, subject }: RankTrendChartProps) {
    const [showAll, setShowAll] = useState(false);

    useEffect(() => {
        setShowAll(false);
    }, [subject, data]);

    const subjectColor = SUBJECT_COLORS[subject as keyof typeof SUBJECT_COLORS] || SUBJECT_COLORS['default'];
    const visibleData = showAll || data.length <= 10 ? data : data.slice(-10);

    // Filter out null ranks or create gap? Recharts handles nulls by creating gaps.
    const chartData = visibleData.map(d => ({
        topic: d.topic,
        rank: d.rank ?? null
    }));

    const maxTopicLength = Math.max(...visibleData.map(d => (d && typeof d.topic === 'string') ? d.topic.length : 0), 10);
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
                    <LineChart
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
                            reversed
                            tick={{ fontSize: 12, fill: '#64748b' }}
                            tickLine={false}
                            axisLine={{ stroke: '#cbd5e1' }}
                            domain={[1, 'auto']}
                            allowDecimals={false}
                            label={{ value: 'Better Rank →', angle: -90, position: 'insideLeft', offset: 0, fill: '#94a3b8', fontSize: 12 }}
                        />
                        <Tooltip
                            contentStyle={{ borderRadius: '0.5rem', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                        />

                        <Line
                            type="monotone"
                            dataKey="rank"
                            name="Rank"
                            stroke={subjectColor}
                            strokeWidth={3}
                            dot={{ r: 4, fill: subjectColor, strokeWidth: 2 }}
                            activeDot={{ r: 6 }}
                            connectNulls={false} // Connect points if rank is missing? Or leave gap? Plan says "Absent = null". Better to leave gap to show absence. 
                        // Actually, for trend, gaps are better. connectNulls={false} is default.
                        />
                    </LineChart>
                </ResponsiveContainer>
            </FullScreenChart>
            <p style={{ textAlign: 'center', fontSize: '0.8rem', color: '#94a3b8', marginTop: '0.5rem', fontStyle: 'italic' }}>
                Click any point to locate and highlight its corresponding row in the Detailed Report table below
            </p>
        </div>
    );
}
