import React, { useMemo, useState, useEffect } from 'react';
import { 
    AreaChart, Area, LineChart, Line, BarChart, Bar, 
    XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, 
    PieChart, Pie, Cell, Legend, ReferenceLine
} from 'recharts';
import { formatCurrency, formatLitres } from '../utils';
import { MONTHS } from '../constants';
import * as Icons from './Icons';

// --- COLOR PALETTE ---
const YEAR_COLORS = {
    2022: '#9ca3af', 2023: '#3b82f6', 2024: '#10b981', 2025: '#f59e0b', 2026: '#8b5cf6'
};
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#14b8a6', '#f97316'];

// --- UI COMPONENTS ---
const Card = ({ children, className = "" }) => (
    <div className={`bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm ${className}`}>
        {children}
    </div>
);

const KpiCard = ({ title, value, subValue, trend, trendLabel, icon: Icon, color = "blue" }) => (
    <Card className="p-5 flex items-start justify-between hover:shadow-md transition-shadow">
        <div>
            <div className="text-xs font-bold text-gray-400 dark:text-gray-500 uppercase tracking-wider mb-1">{title}</div>
            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{value}</div>
            {trend !== null && trend !== undefined && (
                <div className={`text-xs font-bold mt-2 flex items-center ${trend >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                    <span className={`px-1.5 py-0.5 rounded mr-1.5 ${trend >= 0 ? 'bg-green-100 dark:bg-green-900/30' : 'bg-red-100 dark:bg-red-900/30'}`}>
                        {trend > 0 ? '+' : ''}{trend.toFixed(1)}%
                    </span>
                    <span className="text-gray-400 dark:text-gray-500 font-medium">{trendLabel}</span>
                </div>
            )}
            {subValue && !trend && <div className="text-xs font-bold mt-1 text-gray-400">{subValue}</div>}
        </div>
        <div className={`p-3 rounded-lg bg-${color}-50 dark:bg-${color}-900/30 text-${color}-600 dark:text-${color}-400`}>
            {Icon ? <Icon className="w-6 h-6" /> : <div className="w-6 h-6" />} 
        </div>
    </Card>
);

// --- HELPER: CALCULATE COGS ---
const calculateItemCOGS = (item, config) => {
    if (!config) return 0;
    
    let typeKey = null;
    const size = item.product.toLowerCase();
    if (size.includes('50l')) typeKey = 'k50';
    else if (size.includes('30l')) typeKey = 'k30';
    else if (size.includes('4-pack') || size.includes('four-pack')) typeKey = 'pack4';
    else if (size.includes('6-pack') || size.includes('six-pack')) typeKey = 'pack6';

    if (typeKey && config.imported_costs?.[item.style]?.[typeKey]) {
        return config.imported_costs[item.style][typeKey] * item.quantity;
    }

    const liquidCostPerL = config.liquid?.styles?.[item.style] || config.liquid?.default_per_L || 1.50;
    const liquidCost = item.litres * liquidCostPerL;

    let packagingCost = 0;
    const m = config.materials || {};

    if (typeKey === 'pack4') {
        const unitPackCost = (4 * ((m.can||0.28) + (m.lid||0.04) + (m.label||0.15))) + (m.holder||0.18) + ((m.flat||0.65)/6);
        packagingCost = unitPackCost * item.quantity;
    } else if (typeKey === 'pack6') {
        const unitPackCost = (6 * ((m.can||0.28) + (m.lid||0.04) + (m.label||0.15))) + (m.holder||0.18) + ((m.flat||0.65)/4);
        packagingCost = unitPackCost * item.quantity;
    }

    return liquidCost + packagingCost;
};

// --- MAIN COMPONENT ---
export default function TastingRoomAnalysis({ data, wholesaleStats, onDeleteReport }) {
    const [viewMode, setViewMode] = useState('overview'); 
    const [selectedMonthDetail, setSelectedMonthDetail] = useState(null);
    const [selectedStyle, setSelectedStyle] = useState(null); 
    const [matrixYear, setMatrixYear] = useState(new Date().getFullYear());
    const [skuMatrixYear, setSkuMatrixYear] = useState(new Date().getFullYear());
    const [trendTimeframe, setTrendTimeframe] = useState('all');
    
    const [showReportsModal, setShowReportsModal] = useState(false);
    const [merchFilter, setMerchFilter] = useState(null); 

    const [cogsConfig, setCogsConfig] = useState(null);
    useEffect(() => {
        const saved = localStorage.getItem('whitetooth_logistics_v10');
        if (saved) {
            try { setCogsConfig(JSON.parse(saved)); } catch (e) { console.error("Failed to load COGS", e); }
        }
    }, []);

    // 1. DATA PROCESSING ENGINE
    const stats = useMemo(() => {
        if (!data || data.length === 0) return null;

        // Deduplication
        const monthGroups = {};
        data.forEach(d => {
            const key = `${d.year}-${d.month}`;
            if (!monthGroups[key]) monthGroups[key] = new Set();
            monthGroups[key].add(d.reportId);
        });

        const activeReportIds = new Set();
        Object.values(monthGroups).forEach(idSet => {
            const sortedIds = Array.from(idSet).sort();
            activeReportIds.add(sortedIds[sortedIds.length - 1]); 
        });

        const cleanData = data.filter(d => activeReportIds.has(d.reportId));

        const years = new Set();
        const monthlyData = {}; 
        const styleTotals = {}; 
        const styleTotalsYTD = {}; 
        const styleTotalsPrevYTD = {}; 
        const styleTotalsMonth = {}; 
        const cats = { 'Apparel': 0, 'Headwear': 0, 'Glassware': 0, 'Accessories': 0, 'Other': 0 };
        const merchItems = {};
        const mixTrend = {}; 

        let merchRev = 0;

        const allYears = new Set(cleanData.map(d => d.year));
        const sortedYears = Array.from(allYears).sort();
        const currentYear = sortedYears[sortedYears.length - 1];
        const prevYear = sortedYears.length > 1 ? sortedYears[sortedYears.length - 2] : null;
        const lastFullYear = currentYear - 1;
        const priorFullYear = currentYear - 2;

        let maxYear = 0, maxMonth = -1;
        cleanData.forEach(d => {
            if (d.year > maxYear) { maxYear = d.year; maxMonth = d.month; }
            else if (d.year === maxYear && d.month > maxMonth) { maxMonth = d.month; }
        });

        cleanData.forEach(d => {
            if (d.style === 'Flight') return; 

            if (!d.revenue && !d.litres) return;

            years.add(d.year);
            const mKey = `${d.year}-${d.month}`;
            
            if (!monthlyData[mKey]) monthlyData[mKey] = { year: d.year, month: d.month, revenue: 0, volume: 0, items: [] };
            
            monthlyData[mKey].revenue += d.revenue;
            monthlyData[mKey].volume += d.litres;
            monthlyData[mKey].items.push(d);

            if (!mixTrend[mKey]) mixTrend[mKey] = { name: `${MONTHS[d.month].substring(0,3)} '${d.year.toString().slice(2)}`, sortDate: new Date(d.year, d.month, 1), draftVol: 0, packVol: 0, rev: 0, vol: 0 };
            mixTrend[mKey].rev += d.revenue;
            mixTrend[mKey].vol += d.litres;

            if (d.category === 'Alcohol' || d.litres > 0) {
                const n = d.product.toLowerCase();
                if (n.includes('pack') || n.includes('can') || n.includes('bottle') || n.includes('growler')) {
                    mixTrend[mKey].packVol += d.litres;
                } else {
                    mixTrend[mKey].draftVol += d.litres;
                }

                if (!styleTotals[d.style]) styleTotals[d.style] = { total: 0, byMonth: {}, byYear: {} };
                styleTotals[d.style].total += d.litres;
                if (!styleTotals[d.style].byMonth[mKey]) styleTotals[d.style].byMonth[mKey] = 0;
                styleTotals[d.style].byMonth[mKey] += d.litres;
                
                // YTD Logic
                if (d.year === currentYear) {
                    if (!styleTotalsYTD[d.style]) styleTotalsYTD[d.style] = 0;
                    styleTotalsYTD[d.style] += d.litres;
                }
                if (d.year === prevYear && d.month <= maxMonth) {
                    if (!styleTotalsPrevYTD[d.style]) styleTotalsPrevYTD[d.style] = 0;
                    styleTotalsPrevYTD[d.style] += d.litres;
                }

                if (d.year === maxYear && d.month === maxMonth) {
                    if (!styleTotalsMonth[d.style]) styleTotalsMonth[d.style] = 0;
                    styleTotalsMonth[d.style] += d.litres;
                }
            }

            if (d.category === 'Merchandise') {
                merchRev += d.revenue;
                const n = d.product.toLowerCase();
                let subCat = 'Other';
                if (n.includes('tee') || n.includes('hoodie') || n.includes('shirt')) subCat = 'Apparel';
                else if (n.includes('hat') || n.includes('toque') || n.includes('cap')) subCat = 'Headwear';
                else if (n.includes('glass') || n.includes('mug') || n.includes('cup')) subCat = 'Glassware';
                else if (n.includes('sticker') || n.includes('collar') || n.includes('tote')) subCat = 'Accessories';
                
                cats[subCat] += d.revenue;
                if (!merchItems[d.product]) merchItems[d.product] = { name: d.product, qty: 0, rev: 0, cat: subCat };
                merchItems[d.product].qty += d.quantity;
                merchItems[d.product].rev += d.revenue;
            }
        });

        // --- KPI CALCULATIONS ---
        let ytdRev = 0, prevYtdRev = 0, ytdVol = 0, prevYtdVol = 0;
        let lastFullYearRev = 0, priorFullYearRev = 0;

        for(let m = 0; m < 12; m++) {
            const curKey = `${currentYear}-${m}`;
            const prevKey = `${prevYear}-${m}`;
            const lastFullKey = `${lastFullYear}-${m}`;
            const priorFullKey = `${priorFullYear}-${m}`;

            if (m <= maxMonth) {
                if (monthlyData[curKey]) { ytdRev += monthlyData[curKey].revenue; ytdVol += monthlyData[curKey].volume; }
                if (monthlyData[prevKey]) { prevYtdRev += monthlyData[prevKey].revenue; prevYtdVol += monthlyData[prevKey].volume; }
            }

            if (monthlyData[lastFullKey]) lastFullYearRev += monthlyData[lastFullKey].revenue;
            if (monthlyData[priorFullKey]) priorFullYearRev += monthlyData[priorFullKey].revenue;
        }

        const ytdRevGrowth = prevYtdRev > 0 ? ((ytdRev - prevYtdRev) / prevYtdRev) * 100 : 0;
        const ytdVolGrowth = prevYtdVol > 0 ? ((ytdVol - prevYtdVol) / prevYtdVol) * 100 : 0;
        const fullYearGrowth = priorFullYearRev > 0 ? ((lastFullYearRev - priorFullYearRev) / priorFullYearRev) * 100 : 0;

        const latestMonthKey = `${currentYear}-${maxMonth}`;
        const prevYearMonthKey = prevYear ? `${prevYear}-${maxMonth}` : null;
        const currentMonthRev = monthlyData[latestMonthKey] ? monthlyData[latestMonthKey].revenue : 0;
        const prevYearMonthRev = (prevYearMonthKey && monthlyData[prevYearMonthKey]) ? monthlyData[prevYearMonthKey].revenue : 0;
        const monthlyGrowth = prevYearMonthRev > 0 ? ((currentMonthRev - prevYearMonthRev) / prevYearMonthRev) * 100 : 0;
        const latestMonthLabel = MONTHS[maxMonth];

        const chartData = [];
        for (let m = 0; m < 12; m++) {
            const row = { name: MONTHS[m].substring(0,3) };
            sortedYears.forEach(y => {
                const key = `${y}-${m}`;
                row[y] = monthlyData[key] ? monthlyData[key].revenue : null;
            });
            chartData.push(row);
        }

        const mixChartData = Object.values(mixTrend).sort((a,b) => a.sortDate - b.sortDate).map(d => ({ ...d, revPerL: d.vol > 0 ? d.rev / d.vol : 0 }));

        const styleMovers = [];
        if (prevYear) {
            Object.keys(styleTotals).forEach(style => {
                const curVol = styleTotalsYTD[style] || 0; 
                const prevVol = styleTotalsPrevYTD[style] || 0; 
                if (curVol > 50 || prevVol > 50) { 
                    styleMovers.push({ 
                        beerName: style, 
                        growth: curVol - prevVol, 
                        current: curVol,
                        pct: prevVol > 0 ? ((curVol - prevVol)/prevVol)*100 : 100 
                    });
                }
            });
        }
        styleMovers.sort((a,b) => b.growth - a.growth);

        const latestDate = new Date(maxYear, maxMonth + 1, 0); 
        const maxMonthIndex = maxMonth; 

        return { 
            years: sortedYears, monthlyData, chartData, styleTotals, styleTotalsYTD, styleTotalsMonth,
            merchStats: { total: merchRev, chart: Object.entries(cats).map(([name,v])=>({name,value:v})).filter(x=>x.value>0), items: Object.values(merchItems).sort((a,b)=>b.rev-a.rev) },
            currentYear, prevYear, lastFullYear, 
            mixChartData, styleMovers, latestDate, maxMonthIndex,
            kpis: { 
                ytdRev, ytdRevGrowth, 
                currentMonthRev, monthlyGrowth, latestMonthLabel, 
                ytdVol, ytdVolGrowth,
                fullYearGrowth, lastFullYearRev
            }
        };
    }, [data]);

    // 2. HOLISTIC ENGINE
    const holisticStats = useMemo(() => {
        if (!stats || !wholesaleStats || !wholesaleStats.trendChartData) return null;
        const mergedData = {};
        Object.values(stats.monthlyData).forEach(tr => {
            const key = `${tr.year}-${tr.month}`;
            if (!mergedData[key]) mergedData[key] = { year: tr.year, month: tr.month, sortDate: new Date(tr.year, tr.month, 1), name: `${MONTHS[tr.month].substring(0,3)} '${tr.year.toString().slice(2)}`, trVol: 0, wsVol: 0, trRev: 0, wsRev: 0 };
            mergedData[key].trVol += tr.volume;
            mergedData[key].trRev += tr.revenue;
        });
        wholesaleStats.trendChartData.forEach(ws => {
            const key = `${ws.year}-${ws.month}`;
            if (!mergedData[key]) mergedData[key] = { year: ws.year, month: ws.month, sortDate: new Date(ws.year, ws.month, 1), name: `${MONTHS[ws.month].substring(0,3)} '${ws.year.toString().slice(2)}`, trVol: 0, wsVol: 0, trRev: 0, wsRev: 0 };
            mergedData[key].wsVol += ws.litres;
            mergedData[key].wsRev += ws.revenue;
        });
        const timeline = Object.values(mergedData).sort((a,b) => a.sortDate - b.sortDate);
        const currentYear = stats.currentYear;
        const currentYearData = timeline.filter(d => d.year === currentYear);
        const totalTrVol = currentYearData.reduce((s, c) => s + c.trVol, 0);
        const totalWsVol = currentYearData.reduce((s, c) => s + c.wsVol, 0);
        const trShare = (totalTrVol / (totalTrVol + totalWsVol)) * 100;
        return { timeline, totalTrVol, totalWsVol, trShare };
    }, [stats, wholesaleStats]);

    // --- RENDER HELPERS ---
    const monthDetailStats = useMemo(() => {
        if (!selectedMonthDetail || !stats) return null;
        const mData = stats.monthlyData[selectedMonthDetail];
        if (!mData) return null;
        const styles = {};
        const merch = [];
        mData.items.forEach(d => {
            if (d.category === 'Merchandise') merch.push(d);
            else if (d.litres > 0) {
                if (!styles[d.style]) styles[d.style] = { name: d.style, vol: 0, rev: 0 };
                styles[d.style].vol += d.litres;
                styles[d.style].rev += d.revenue;
            }
        });
        return { title: `${MONTHS[mData.month]} ${mData.year}`, revenue: mData.revenue, volume: mData.volume, topStyles: Object.values(styles).sort((a,b) => b.vol - a.vol), merchList: merch.sort((a,b) => b.revenue - a.revenue) };
    }, [selectedMonthDetail, stats]);

    // --- STYLE DETAIL STATS (KPIs and Seasonality Overlay) ---
    const styleDetailStats = useMemo(() => {
        if (!selectedStyle || !data || !stats) return null;
        
        // 1. FILTER ITEMS FOR STYLE
        const relevantItems = data.filter(d => d.style === selectedStyle);
        
        // 2. AGGREGATE TOTALS
        let vol = 0, rev = 0;
        let cogs = 0; 
        const formats = {}, skuMatrix = {};
        
        // For Seasonality Comparison:
        const currentYear = stats.currentYear;
        const lastFullYear = stats.currentYear - 1; 
        
        const seasonalMap = Array(12).fill(null).map((_, i) => ({ 
            name: MONTHS[i].substring(0,3), 
            [currentYear]: 0,
            [lastFullYear]: 0
        }));

        // YTD Calculation Vars
        let ytdVol = 0, prevYtdVol = 0;
        let ytdRev = 0, prevYtdRev = 0;

        relevantItems.forEach(d => {
            vol += d.litres; 
            rev += d.revenue;
            if (cogsConfig) cogs += calculateItemCOGS(d, cogsConfig);

            // Populate Formats (Pie Chart Data)
            if (!formats[d.product]) formats[d.product] = { name: d.product, vol: 0 };
            formats[d.product].vol += d.litres;

            // Populate SKU Matrix
            const mKey = `${d.year}-${d.month}`;
            if (!skuMatrix[d.product]) skuMatrix[d.product] = { name: d.product, total: 0, byMonth: {} };
            skuMatrix[d.product].total += d.litres;
            skuMatrix[d.product].byMonth[mKey] = (skuMatrix[d.product].byMonth[mKey] || 0) + d.litres;

            // Populate Seasonality Data
            if (d.year === currentYear) {
                seasonalMap[d.month][currentYear] += d.litres;
                // YTD Sum
                if (d.month <= stats.maxMonthIndex) {
                    ytdVol += d.litres;
                    ytdRev += d.revenue;
                }
            } else if (d.year === lastFullYear) {
                seasonalMap[d.month][lastFullYear] += d.litres;
                // Prev YTD Sum
                if (d.month <= stats.maxMonthIndex) {
                    prevYtdVol += d.litres;
                    prevYtdRev += d.revenue;
                }
            }
        });

        const grossProfit = rev - cogs;
        const gpPerLitre = vol > 0 ? grossProfit / vol : 0;
        
        // Calculate Growth %
        const volGrowth = prevYtdVol > 0 ? ((ytdVol - prevYtdVol) / prevYtdVol) * 100 : 0;
        const revGrowth = prevYtdRev > 0 ? ((ytdRev - prevYtdRev) / prevYtdRev) * 100 : 0;

        return { 
            name: selectedStyle, vol, rev, grossProfit, gpPerLitre,
            seasonalData: seasonalMap, // Comparison Chart Data
            skuMatrix, 
            mixChart: Object.values(formats).map(f => ({ name: f.name, value: f.vol })),
            // New KPIs
            ytdVol, prevYtdVol, volGrowth,
            ytdRev, prevYtdRev, revGrowth
        };
    }, [selectedStyle, data, stats, cogsConfig]);

    if (!stats) return <div className="p-8 text-center text-gray-400">No Tasting Room Data Loaded</div>;
    const goHome = () => { setSelectedMonthDetail(null); setSelectedStyle(null); setViewMode('overview'); };

    return (
        <div className="space-y-6 pb-20 animate-fadeIn relative">
            
            {/* --- CONTROLS --- */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg self-start">
                    <button onClick={goHome} className={`px-4 py-2 text-sm font-bold rounded-md transition-all ${viewMode === 'overview' && !selectedMonthDetail && !selectedStyle ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'}`}>Overview</button>
                    <button onClick={() => { setViewMode('merch'); setSelectedMonthDetail(null); setSelectedStyle(null); }} className={`px-4 py-2 text-sm font-bold rounded-md transition-all ${viewMode === 'merch' ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-400 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'}`}>Merchandise</button>
                    {wholesaleStats && (
                        <button onClick={() => { setViewMode('holistic'); setSelectedMonthDetail(null); setSelectedStyle(null); }} className={`px-4 py-2 text-sm font-bold rounded-md transition-all ${viewMode === 'holistic' ? 'bg-white dark:bg-gray-600 text-purple-600 dark:text-purple-400 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'}`}>
                            <Icons.Globe className="w-4 h-4 inline mr-1"/>Holistic
                        </button>
                    )}
                    <button onClick={() => setShowReportsModal(true)} className="px-4 py-2 text-sm font-bold rounded-md text-gray-500 dark:text-gray-400 hover:text-red-500 hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
                        <Icons.Settings className="w-4 h-4" />
                    </button>
                </div>
                {!selectedStyle && viewMode !== 'holistic' && (
                    <select 
                        className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-bold text-gray-700 dark:text-gray-300 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-blue-500 w-full md:w-64"
                        onChange={(e) => { if (e.target.value) { setSelectedMonthDetail(e.target.value); setSelectedStyle(null); } else { setSelectedMonthDetail(null); } }}
                        value={selectedMonthDetail || ""}
                    >
                        <option value="">Drill Down Month...</option>
                        {Object.keys(stats.monthlyData).sort((a, b) => {
                            const [yA, mA] = a.split('-').map(Number);
                            const [yB, mB] = b.split('-').map(Number);
                            if (yA !== yB) return yB - yA;
                            return mB - mA;
                        }).map(key => { 
                            const d = stats.monthlyData[key]; 
                            return <option key={key} value={key}>{MONTHS[d.month]} {d.year}</option> 
                        })}
                    </select>
                )}
            </div>

            {/* --- REPORTS MODAL --- */}
            {showReportsModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
                    <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl p-6 w-full max-w-lg max-h-[80vh] overflow-hidden flex flex-col">
                        <div className="flex justify-between items-center mb-4">
                            <h3 className="text-lg font-bold text-gray-800 dark:text-white">Manage Reports</h3>
                            <button onClick={() => setShowReportsModal(false)} className="text-gray-400 hover:text-gray-600"><Icons.X className="w-6 h-6"/></button>
                        </div>
                        <div className="overflow-y-auto flex-1 space-y-2 pr-2">
                            {Object.values(stats.monthlyData).sort((a,b) => b.year - a.year || b.month - a.month).map(d => (
                                <div key={`${d.year}-${d.month}`} className="flex items-center justify-between bg-gray-50 dark:bg-gray-700/50 p-3 rounded-lg border border-gray-100 dark:border-gray-700">
                                    <div>
                                        <div className="text-sm font-bold text-gray-800 dark:text-white">{MONTHS[d.month]} {d.year}</div>
                                        <div className="text-xs text-gray-500">Rev: {formatCurrency(d.revenue)}</div>
                                    </div>
                                    <button 
                                        onClick={() => {
                                            if(window.confirm(`Delete report for ${MONTHS[d.month]} ${d.year}?`)) {
                                                onDeleteReport(`TB-Report-${d.year}-${d.month}`);
                                            }
                                        }} 
                                        className="text-red-400 hover:text-red-600 p-2 hover:bg-red-50 dark:hover:bg-red-900/30 rounded-full transition-colors"
                                    >
                                        <Icons.Trash className="w-4 h-4"/>
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* --- VIEW: HOLISTIC --- */}
            {viewMode === 'holistic' && holisticStats ? (
                 <div className="space-y-6">
                    <div className="flex items-center gap-3">
                        <h2 className="text-xl font-bold text-gray-800 dark:text-white">Holistic Channel Analysis ({stats.currentYear})</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <KpiCard title="Tasting Room Vol" value={formatLitres(holisticStats.totalTrVol)} icon={Icons.Beer} color="blue" />
                        <KpiCard title="Wholesale Vol" value={formatLitres(holisticStats.totalWsVol)} icon={Icons.Globe} color="green" />
                        <KpiCard title="Tasting Room Share" value={`${holisticStats.trShare.toFixed(1)}%`} subValue="of Total Vol" icon={Icons.PieChart} color="purple" />
                    </div>
                    <Card className="p-6">
                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Total Output Mix (Litres)</h4>
                        <div className="h-80">
                            <ResponsiveContainer>
                                <BarChart data={holisticStats.timeline.slice(-24)}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                    <XAxis dataKey="name" tick={{fontSize:10}} />
                                    <YAxis tickFormatter={(v)=>`${v/100} hL`} />
                                    <Tooltip cursor={{fill: 'transparent'}} contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}} formatter={(val, name) => [formatLitres(val), name === 'trVol' ? 'Tasting Room' : 'Wholesale']} labelStyle={{color: '#9ca3af', marginBottom: '5px'}}/>
                                    <Legend />
                                    <Bar dataKey="wsVol" name="Wholesale" stackId="a" fill="#10b981" />
                                    <Bar dataKey="trVol" name="Tasting Room" stackId="a" fill="#3b82f6" />
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>
                    <Card className="p-6">
                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Revenue Trends Comparison</h4>
                        <div className="h-80">
                            <ResponsiveContainer>
                                <LineChart data={holisticStats.timeline.slice(-24)}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                    <XAxis dataKey="name" tick={{fontSize:10}} />
                                    <YAxis tickFormatter={(v)=>`$${v/1000}k`} />
                                    <Tooltip contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}} formatter={(val, name) => [formatCurrency(val), name === 'trRev' ? 'Tasting Room' : 'Wholesale']}/>
                                    <Legend />
                                    <Line type="monotone" dataKey="trRev" name="Tasting Room" stroke="#3b82f6" strokeWidth={3} dot={false} />
                                    <Line type="monotone" dataKey="wsRev" name="Wholesale" stroke="#10b981" strokeWidth={3} dot={false} />
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>
                 </div>
            ) : 

            /* VIEW: STYLE DRILLDOWN */
            selectedStyle && styleDetailStats ? (
                <div className="space-y-6">
                    <div className="flex items-center gap-3">
                        <button onClick={() => setSelectedStyle(null)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors text-gray-600 dark:text-gray-400"><Icons.ChevronLeft className="w-5 h-5"/></button>
                        <div>
                            <h2 className="text-xl font-bold text-gray-800 dark:text-white">{styleDetailStats.name}</h2>
                            <p className="text-xs text-gray-500">Style Profile & SKU Analysis</p>
                        </div>
                    </div>
                    
                    {/* NEW KPI CARDS (YTD GROWTH) */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <KpiCard 
                            title={`YTD Volume (${stats.currentYear})`} 
                            value={formatLitres(styleDetailStats.ytdVol)} 
                            trend={styleDetailStats.volGrowth}
                            trendLabel="vs Last Year (YTD)"
                            icon={Icons.Beer} 
                            color="blue" 
                        />
                        <KpiCard 
                            title={`YTD Revenue (${stats.currentYear})`} 
                            value={formatCurrency(styleDetailStats.ytdRev)} 
                            trend={styleDetailStats.revGrowth}
                            trendLabel="vs Last Year (YTD)"
                            icon={Icons.TrendingUp} 
                            color="green" 
                        />
                        <Card className="p-4 flex flex-col justify-center items-center text-center">
                            <div className="text-xs font-bold text-gray-400 uppercase mb-1">Gross Profit / Litre</div>
                            <div className={`text-2xl font-extrabold ${styleDetailStats.gpPerLitre > 4 ? 'text-green-600' : 'text-gray-800 dark:text-white'}`}>
                                {formatCurrency(styleDetailStats.gpPerLitre)} 
                                <span className="text-sm font-medium text-gray-400">/ L</span>
                            </div>
                            <div className="text-[10px] text-gray-400 mt-1">Total GP: {formatCurrency(styleDetailStats.grossProfit)}</div>
                        </Card>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <Card className="lg:col-span-2 p-6">
                            <div className="flex justify-between items-center mb-4">
                                <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase">Seasonality Comparison</h4>
                                <div className="text-xs font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-2 py-1 rounded">
                                    {stats.currentYear} vs {stats.currentYear - 1}
                                </div>
                            </div>
                            <div className="h-64">
                                <ResponsiveContainer>
                                    <LineChart data={styleDetailStats.seasonalData}>
                                        <XAxis dataKey="name" tick={{fontSize:10}} />
                                        <YAxis tick={{fontSize:10}} />
                                        <Tooltip contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}} formatter={(val) => Math.round(val) + " L"} />
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} />
                                        <Legend />
                                        {/* Last Full Year (Dashed) */}
                                        <Line 
                                            type="monotone" 
                                            dataKey={stats.currentYear - 1} 
                                            name={`${stats.currentYear - 1}`}
                                            stroke="#9ca3af" 
                                            strokeDasharray="5 5" 
                                            strokeWidth={2}
                                            dot={false}
                                        />
                                        {/* Current Year (Solid) */}
                                        <Line 
                                            type="monotone" 
                                            dataKey={stats.currentYear} 
                                            name={`${stats.currentYear}`}
                                            stroke="#3b82f6" 
                                            strokeWidth={3}
                                            dot={{r: 4}}
                                        />
                                    </LineChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                        
                        {/* CLEANER PIE CHART (No overlapping labels) */}
                        <Card className="p-6">
                            <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Pack Sizes</h4>
                            <div className="h-64">
                                <ResponsiveContainer>
                                    <PieChart>
                                        <Pie 
                                            data={styleDetailStats.mixChart} 
                                            innerRadius={50} 
                                            outerRadius={70} 
                                            paddingAngle={5} 
                                            dataKey="value" 
                                        >
                                            {styleDetailStats.mixChart.map((e,i)=><Cell key={i} fill={COLORS[i%COLORS.length]}/>)}
                                        </Pie>
                                        <Tooltip formatter={(val, name, props) => [Math.round(val) + " L", props.payload.name]} />
                                        <Legend 
                                            layout="vertical"
                                            verticalAlign="middle"
                                            align="right"
                                            wrapperStyle={{ maxHeight: '100px', overflowY: 'auto' }}
                                        />
                                    </PieChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    </div>
                    
                    {/* TABLE WITH TOTAL ROW */}
                    <Card className="overflow-hidden">
                        <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 flex justify-between items-center">
                            <h4 className="font-bold text-gray-700 dark:text-gray-200 text-sm uppercase">SKU Monthly Breakdown (Litres)</h4>
                            <div className="flex space-x-1 bg-gray-200 dark:bg-gray-700 p-0.5 rounded-lg">
                                {stats.years.map(y => (
                                    <button key={y} onClick={() => setSkuMatrixYear(y)} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${skuMatrixYear === y ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'}`}>{y}</button>
                                ))}
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-xs">
                                <thead>
                                    <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400">
                                        <th className="px-4 py-3 text-left font-bold w-64">SKU / Product</th>
                                        <th className="px-4 py-3 text-right font-bold bg-gray-100 dark:bg-gray-700">Total ({skuMatrixYear})</th>
                                        {MONTHS.map(m => <th key={m} className="px-4 py-3 text-right font-bold uppercase">{m.substring(0,3)}</th>)}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                                    {Object.entries(styleDetailStats.skuMatrix).map(([product, data]) => {
                                        let yearTotal = 0;
                                        const yearCells = MONTHS.map((_, idx) => {
                                            const val = data.byMonth[`${skuMatrixYear}-${idx}`] || 0;
                                            yearTotal += val;
                                            return val;
                                        });
                                        if (yearTotal === 0) return null;
                                        return (
                                            <tr key={product} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                                <td className="px-4 py-2 font-medium">{product}</td>
                                                <td className="px-4 py-2 text-right font-bold bg-gray-50 dark:bg-gray-800/50">{Math.round(yearTotal)}</td>
                                                {yearCells.map((val, idx) => (
                                                    <td key={idx} className={`px-4 py-2 text-right ${val > 0 ? 'text-gray-900 dark:text-gray-100' : 'text-gray-200 dark:text-gray-700'}`}>{val > 0 ? Math.round(val) : '-'}</td>
                                                ))}
                                            </tr>
                                        );
                                    })}
                                    
                                    {/* FOOTER ROW FOR TOTALS */}
                                    <tr className="bg-gray-100 dark:bg-gray-800 font-bold border-t-2 border-gray-200 dark:border-gray-600">
                                        <td className="px-4 py-3 text-left">TOTAL</td>
                                        <td className="px-4 py-3 text-right">
                                            {Math.round(Object.values(styleDetailStats.skuMatrix).reduce((acc, curr) => {
                                                const yearTotal = MONTHS.reduce((s, _, idx) => s + (curr.byMonth[`${skuMatrixYear}-${idx}`] || 0), 0);
                                                return acc + yearTotal;
                                            }, 0))}
                                        </td>
                                        {MONTHS.map((_, idx) => {
                                            const colTotal = Object.values(styleDetailStats.skuMatrix).reduce((acc, curr) => {
                                                return acc + (curr.byMonth[`${skuMatrixYear}-${idx}`] || 0);
                                            }, 0);
                                            return <td key={idx} className="px-4 py-3 text-right">{colTotal > 0 ? Math.round(colTotal) : '-'}</td>;
                                        })}
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            ) : 

            /* VIEW: MONTHLY DETAIL */
            selectedMonthDetail && monthDetailStats ? (
                <div className="space-y-6">
                    <div className="flex items-center gap-3">
                        <button onClick={() => setSelectedMonthDetail(null)} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-full transition-colors text-gray-600 dark:text-gray-400"><Icons.ChevronLeft className="w-5 h-5"/></button>
                        <h2 className="text-xl font-bold text-gray-800 dark:text-white">{monthDetailStats.title}</h2>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <KpiCard title="Total Revenue" value={formatCurrency(monthDetailStats.revenue)} icon={Icons.TrendingUp} />
                        <KpiCard title="Volume Poured" value={formatLitres(monthDetailStats.volume)} icon={Icons.Beer} color="purple" />
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card className="overflow-hidden">
                            <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50"><h4 className="font-bold text-gray-700 dark:text-gray-200 text-sm uppercase">Beer Sales (Click for Detail)</h4></div>
                            <div className="overflow-x-auto max-h-96">
                                <table className="min-w-full text-sm">
                                    <thead className="bg-white dark:bg-gray-800 sticky top-0 z-10"><tr className="text-gray-500 text-xs uppercase"><th className="px-4 py-3 text-left">Style</th><th className="px-4 py-3 text-right">Vol</th><th className="px-4 py-3 text-right">Rev</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                                        {monthDetailStats.topStyles.map((s, i) => (
                                            <tr key={i} onClick={() => setSelectedStyle(s.name)} className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors">
                                                <td className="px-4 py-3 font-medium text-blue-600 dark:text-blue-400">{s.name}</td>
                                                <td className="px-4 py-3 text-right font-bold">{Math.round(s.vol)} L</td>
                                                <td className="px-4 py-3 text-right">{formatCurrency(s.rev)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                        <Card className="overflow-hidden">
                            <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50"><h4 className="font-bold text-gray-700 dark:text-gray-200 text-sm uppercase">Merchandise</h4></div>
                            <div className="overflow-x-auto max-h-96">
                                <table className="min-w-full text-sm">
                                    <thead className="bg-white dark:bg-gray-800 sticky top-0 z-10"><tr className="text-gray-500 text-xs uppercase"><th className="px-4 py-3 text-left">Item</th><th className="px-4 py-3 text-right">Qty</th><th className="px-4 py-3 text-right">Rev</th></tr></thead>
                                    <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                                        {monthDetailStats.merchList.map((m, i) => (
                                            <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                                <td className="px-4 py-3 font-medium truncate max-w-[200px]">{m.product}</td>
                                                <td className="px-4 py-3 text-right">{m.quantity}</td>
                                                <td className="px-4 py-3 text-right font-bold">{formatCurrency(m.revenue)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    </div>
                </div>
            ) : 
            
            /* VIEW: MERCH */
            viewMode === 'merch' ? (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Card className="p-6 h-80">
                            <div className="flex justify-between items-center mb-4">
                                <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase">Revenue Mix (Click Slice to Filter)</h4>
                                {merchFilter && <button onClick={() => setMerchFilter(null)} className="text-xs text-blue-600 font-bold hover:underline">Clear Filter</button>}
                            </div>
                            <ResponsiveContainer>
                                <PieChart>
                                    <Pie 
                                        data={stats.merchStats.chart} 
                                        innerRadius={60} 
                                        outerRadius={80} 
                                        paddingAngle={5} 
                                        dataKey="value" 
                                        label={({percent}) => `${(percent * 100).toFixed(0)}%`}
                                        onClick={(data) => setMerchFilter(data.name)}
                                        className="cursor-pointer"
                                    >
                                        {stats.merchStats.chart.map((e, i) => (
                                            <Cell key={`cell-${i}`} fill={merchFilter && merchFilter !== e.name ? '#e5e7eb' : COLORS[i % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip formatter={formatCurrency} />
                                    <Legend 
                                        layout="vertical"
                                        verticalAlign="middle"
                                        align="right"
                                        wrapperStyle={{ maxHeight: '100px', overflowY: 'auto' }}
                                    />
                                </PieChart>
                            </ResponsiveContainer>
                        </Card>
                        <Card className="p-6 flex flex-col justify-center items-center text-center">
                            <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-full mb-4"><Icons.Users className="w-8 h-8 text-purple-600 dark:text-purple-400" /></div>
                            <div className="text-sm text-gray-500 dark:text-gray-400 uppercase font-bold mb-2">Total Merch Revenue</div>
                            <div className="text-4xl font-extrabold text-gray-900 dark:text-white">{formatCurrency(stats.merchStats.total)}</div>
                        </Card>
                    </div>
                    <Card className="overflow-hidden">
                        <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 flex justify-between items-center">
                            <h4 className="font-bold text-gray-700 dark:text-gray-200 text-sm uppercase">{merchFilter ? `Top Selling ${merchFilter}` : 'Top Selling Items'}</h4>
                            {merchFilter && <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">Filtered: {merchFilter}</span>}
                        </div>
                        <div className="overflow-x-auto max-h-96">
                            <table className="min-w-full text-sm">
                                <thead className="bg-white dark:bg-gray-800 sticky top-0"><tr className="text-gray-500 text-xs uppercase"><th className="px-6 py-3 text-left font-bold">Item</th><th className="px-6 py-3 text-left font-bold">Category</th><th className="px-6 py-3 text-right font-bold">Qty</th><th className="px-6 py-3 text-right font-bold">Rev</th></tr></thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                                    {stats.merchStats.items
                                        .filter(item => !merchFilter || item.cat === merchFilter) // FILTER LOGIC
                                        .slice(0, 50).map((item, i) => (
                                        <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                            <td className="px-6 py-3 font-medium">{item.name}</td>
                                            <td className="px-6 py-3"><span className="bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded text-xs">{item.cat}</span></td>
                                            <td className="px-6 py-3 text-right">{item.qty}</td>
                                            <td className="px-6 py-3 text-right font-bold">{formatCurrency(item.rev)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            ) : (
                /* VIEW: OVERVIEW */
                <div className="space-y-6">
                    {/* KPI CARDS */}
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                        <KpiCard 
                            title={`YTD Revenue (${stats.currentYear})`} 
                            value={formatCurrency(stats.kpis.ytdRev)} 
                            trend={stats.kpis.ytdRevGrowth}
                            trendLabel="vs Last Year (YTD)"
                            icon={Icons.TrendingUp} 
                        />
                        <KpiCard 
                            title={`${stats.kpis.latestMonthLabel} Revenue`} 
                            value={formatCurrency(stats.kpis.currentMonthRev)} 
                            trend={stats.kpis.monthlyGrowth}
                            trendLabel={`vs ${stats.kpis.latestMonthLabel} ${stats.prevYear}`}
                            icon={Icons.Activity} 
                            color="purple" 
                        />
                        <KpiCard 
                            title={`YTD Volume (${stats.currentYear})`} 
                            value={formatLitres(stats.kpis.ytdVol)} 
                            trend={stats.kpis.ytdVolGrowth}
                            trendLabel="vs Last Year (YTD)"
                            icon={Icons.Beer} 
                            color="green" 
                        />
                        {/* NEW: Full Year Growth Card */}
                        <KpiCard 
                            title={`Full Year Growth (${stats.lastFullYear})`} 
                            value={`${stats.kpis.fullYearGrowth.toFixed(1)}%`}
                            trend={stats.kpis.fullYearGrowth}
                            trendLabel={`vs ${stats.lastFullYear - 1}`}
                            subValue={`Total: ${formatCurrency(stats.kpis.lastFullYearRev)}`}
                            icon={Icons.BarChart2} 
                            color="orange" 
                        />
                    </div>

                    {/* TOP SELLERS */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* THIS MONTH */}
                        <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-100 dark:border-gray-700">
                            <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">Top Sellers ({stats.kpis.latestMonthLabel})</h4>
                            <div className="space-y-2">
                                {Object.entries(stats.styleTotalsMonth)
                                    .sort((a,b) => b[1] - a[1])
                                    .slice(0, 5)
                                    .map(([style, val]) => (
                                        <div key={style} onClick={() => setSelectedStyle(style)} className="flex justify-between items-center bg-white dark:bg-gray-800 p-2 rounded border border-gray-100 dark:border-gray-700 cursor-pointer hover:border-blue-400 transition-colors">
                                            <span className="text-sm font-bold text-gray-700 dark:text-gray-200">{style}</span>
                                            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{formatLitres(val)}</span>
                                        </div>
                                    ))
                                }
                            </div>
                        </div>

                        {/* THIS YEAR (YTD) */}
                        <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-100 dark:border-gray-700">
                            <h4 className="text-xs font-bold text-gray-400 uppercase mb-3">Top Sellers ({stats.currentYear})</h4>
                            <div className="space-y-2">
                                {Object.entries(stats.styleTotalsYTD)
                                    .sort((a,b) => b[1] - a[1])
                                    .slice(0, 5)
                                    .map(([style, val]) => (
                                        <div key={style} onClick={() => setSelectedStyle(style)} className="flex justify-between items-center bg-white dark:bg-gray-800 p-2 rounded border border-gray-100 dark:border-gray-700 cursor-pointer hover:border-blue-400 transition-colors">
                                            <span className="text-sm font-bold text-gray-700 dark:text-gray-200">{style}</span>
                                            <span className="text-xs font-bold text-green-600 dark:text-green-400">{formatLitres(val)}</span>
                                        </div>
                                    ))
                                }
                            </div>
                        </div>
                    </div>

                    <Card className="p-6">
                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Revenue Seasonality (YoY)</h4>
                        <div className="h-72">
                            <ResponsiveContainer>
                                <LineChart data={stats.chartData}>
                                    <CartesianGrid vertical={false} stroke="#f3f4f6" strokeOpacity={0.1} />
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{fontSize: 11, fill: '#6b7280'}} />
                                    <YAxis axisLine={false} tickLine={false} tick={{fontSize: 11, fill: '#6b7280'}} tickFormatter={(v) => `$${v/1000}k`} />
                                    <Tooltip contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}} formatter={(val) => formatCurrency(val)}/>
                                    <Legend verticalAlign="top" height={36}/>
                                    {stats.years.map((y) => {
                                        const color = YEAR_COLORS[y] || '#9ca3af';
                                        const isCurrent = y === stats.currentYear;
                                        return <Line key={y} type="monotone" dataKey={y} name={y.toString()} stroke={color} strokeWidth={isCurrent ? 3 : 2} dot={isCurrent ? {r: 3} : false} strokeDasharray={isCurrent ? '' : '5 5'}/>
                                    })}
                                </LineChart>
                            </ResponsiveContainer>
                        </div>
                    </Card>

                    {/* FIXED GROWTH LEADERS GRAPH - NOW A BAR CHART WITH CORRECT DATA KEYS */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <Card className="p-6">
                            <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Growth Leaders (YTD vs Last Year YTD)</h4>
                            <div className="h-64">
                                <ResponsiveContainer>
                                    <BarChart 
                                        layout="vertical"
                                        data={stats.styleMovers.slice(0, 8)}
                                        margin={{top: 5, right: 30, left: 20, bottom: 5}}
                                    >
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                                        <XAxis type="number" hide />
                                        <YAxis dataKey="beerName" type="category" width={100} tick={{fontSize: 10}} />
                                        <Tooltip 
                                            cursor={{fill: 'transparent'}}
                                            contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}}
                                            formatter={(val) => [formatLitres(val), 'Vol Change']}
                                        />
                                        <ReferenceLine x={0} stroke="#9ca3af" />
                                        <Bar dataKey="growth" name="Volume Growth">
                                            {stats.styleMovers.slice(0, 8).map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={entry.growth > 0 ? '#10b981' : '#ef4444'} />
                                            ))}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                        <Card className="p-6">
                            <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Pack vs Draft Trend (Litres)</h4>
                            <div className="h-56">
                                <ResponsiveContainer>
                                    <BarChart data={stats.mixChartData}>
                                        <XAxis dataKey="name" tick={{fontSize:10}} />
                                        <Tooltip formatter={(val) => Math.round(val) + " L"} />
                                        <Legend />
                                        <Bar dataKey="draftVol" name="On-Premise" stackId="a" fill="#3b82f6" />
                                        <Bar dataKey="packVol" name="To-Go" stackId="a" fill="#10b981" />
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </Card>
                    </div>

                    <Card className="overflow-hidden">
                        <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-800/50 flex justify-between items-center">
                            <h4 className="font-bold text-gray-700 dark:text-gray-200 text-sm uppercase">Volume Matrix (Litres)</h4>
                            <div className="flex space-x-1 bg-gray-200 dark:bg-gray-700 p-0.5 rounded-lg">
                                {stats.years.map(y => (
                                    <button key={y} onClick={() => setMatrixYear(y)} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${matrixYear === y ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700'}`}>{y}</button>
                                ))}
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-xs">
                                <thead>
                                    <tr className="bg-gray-50 dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400">
                                        <th className="px-4 py-3 text-left font-bold w-64">SKU / Product</th>
                                        <th className="px-4 py-3 text-right font-bold bg-gray-100 dark:bg-gray-700">Total ({matrixYear})</th>
                                        {MONTHS.map(m => <th key={m} className="px-4 py-3 text-right font-bold uppercase">{m.substring(0,3)}</th>)}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-gray-700 dark:text-gray-300">
                                    {Object.entries(stats.styleTotals).sort((a,b) => b[1].total - a[1].total).slice(0, 25).map(([style, data]) => {
                                        let yearTotal = 0;
                                        const yearCells = MONTHS.map((_, idx) => {
                                            const val = data.byMonth[`${matrixYear}-${idx}`] || 0;
                                            yearTotal += val;
                                            return val;
                                        });
                                        if (yearTotal === 0) return null;
                                        return (
                                            <tr key={style} onClick={() => setSelectedStyle(style)} className="cursor-pointer hover:bg-blue-50 dark:hover:bg-blue-900/30 transition-colors">
                                                <td className="px-4 py-2 font-medium sticky left-0 bg-white dark:bg-gray-800 border-r dark:border-gray-700 text-blue-600 dark:text-blue-400">{style}</td>
                                                <td className="px-4 py-2 text-right font-bold text-gray-800 dark:text-white bg-gray-50 dark:bg-gray-800/50">{Math.round(yearTotal)}</td>
                                                {yearCells.map((val, idx) => (
                                                    <td key={idx} className={`px-4 py-2 text-right ${val > 0 ? 'text-gray-900 dark:text-gray-100' : 'text-gray-200 dark:text-gray-700'}`}>{val > 0 ? Math.round(val) : '-'}</td>
                                                ))}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}