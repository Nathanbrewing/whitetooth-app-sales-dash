import React, { useState, useMemo, useEffect } from 'react';
import { 
    LineChart, Line, BarChart, Bar, CartesianGrid, XAxis, YAxis, 
    Tooltip, ResponsiveContainer, Cell, Legend, AreaChart, Area, PieChart, Pie 
} from 'recharts';
import * as Icons from './Icons';
import { formatLitres, formatPercent, getRegion } from '../utils';
import { MONTHS } from '../constants';

const ProductTrends = ({ stats, resolveStyle, hiddenProducts = [], onToggleHidden }) => {
    
    // --- STATE ---
    const [selectedStyle, setSelectedStyle] = useState('');
    const [regionFilter, setRegionFilter] = useState('All');
    const [packFilter, setPackFilter] = useState('All'); 
    const [sortMode, setSortMode] = useState('volume'); 
    const [searchTerm, setSearchTerm] = useState('');
    const [viewHistorical, setViewHistorical] = useState(false);
    
    // NEW: Toggle to view the "Trash" bin
    const [showHiddenList, setShowHiddenList] = useState(false);

    const YEAR_COLORS = {
        0: '#2563eb', // Current (Blue)
        1: '#16a34a', // Prev (Green)
        2: '#9333ea', // 2 Years Ago (Purple)
        3: '#f59e0b', // 3 Years Ago (Amber)
    };

    // --- 1. FILTER & LIST LOGIC ---
    const productList = useMemo(() => {
        if (!stats) return [];
        const curYear = stats.years[stats.years.length - 1];
        const styleMap = {};
        
        stats.allItems.forEach(item => {
            if (item.style === 'Flight') return;
            if (regionFilter !== 'All' && getRegion(item.city) !== regionFilter) return;
            
            const size = (item.size || "").toLowerCase();
            const isKeg = size.includes('keg') || size.includes('20') || size.includes('30') || size.includes('50');
            if (packFilter === 'Cans' && isKeg) return;
            if (packFilter === 'Kegs' && !isKeg) return;

            const cleanName = resolveStyle ? resolveStyle(item.style) : item.style;

            // --- HIDE/SHOW LOGIC ---
            const isHidden = hiddenProducts.includes(cleanName);
            
            // If we are viewing the "Trash", ONLY show hidden items.
            // If we are viewing "Active", ONLY show non-hidden items.
            if (showHiddenList && !isHidden) return; 
            if (!showHiddenList && isHidden) return; 

            if (item.year === curYear) {
                styleMap[cleanName] = (styleMap[cleanName] || 0) + item.litres;
            }
        });

        let list = Object.entries(styleMap).map(([name, vol]) => ({ name, volume: vol }));

        if (searchTerm) {
            list = list.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()));
        }

        return list.sort((a, b) => {
            if (sortMode === 'alpha') return a.name.localeCompare(b.name);
            return b.volume - a.volume;
        });
    }, [stats, regionFilter, packFilter, searchTerm, sortMode, resolveStyle, hiddenProducts, showHiddenList]);

    // Initialize selection safely
    useEffect(() => {
        if (productList.length > 0 && !selectedStyle) {
            setSelectedStyle(productList[0].name);
        }
    }, [productList, selectedStyle]);

    // --- 2. CHART & DEEP DIVE LOGIC ---
    const analysis = useMemo(() => {
        if (!stats || !selectedStyle) return null;

        const years = stats.years || [];
        const latestYear = years[years.length - 1];
        const prevYear = years.length > 1 ? years[years.length - 2] : null;
        const priorYear = years.length > 2 ? years[years.length - 3] : null;

        const isHistoryMode = viewHistorical && priorYear; 
        const targetYear = isHistoryMode ? prevYear : latestYear;
        const compareYear = isHistoryMode ? priorYear : prevYear;

        const seasonalData = MONTHS.map((m, i) => ({ name: m, monthIndex: i }));
        const totalsByYear = {}; 
        years.forEach(y => totalsByYear[y] = { style: 0, total: 0 });

        let maxMonthVol = 0;
        let peakMonthName = '-';
        let kegVol = 0;
        let canVol = 0;
        let activeMonths = 0;
        const regionVolumes = {};

        stats.allItems.forEach(item => {
            if (item.style === 'Flight') return;
            const region = getRegion(item.city);
            if (regionFilter !== 'All' && region !== regionFilter) return;
            
            const size = (item.size || "").toLowerCase();
            const isKeg = size.includes('keg') || size.includes('20') || size.includes('30') || size.includes('50');
            if (packFilter === 'Cans' && isKeg) return;
            if (packFilter === 'Kegs' && !isKeg) return;

            const cleanName = resolveStyle ? resolveStyle(item.style) : item.style;

            // Calculate Global Totals (Ignore hidden status for totals, or keep consistency? Usually keep consistent)
            if (totalsByYear[item.year]) totalsByYear[item.year].total += item.litres;

            if (cleanName === selectedStyle) {
                if (seasonalData[item.month]) {
                    seasonalData[item.month][item.year] = (seasonalData[item.month][item.year] || 0) + item.litres;
                }
                if (totalsByYear[item.year]) totalsByYear[item.year].style += item.litres;
                if (item.year === targetYear) {
                    if (isKeg) kegVol += item.litres;
                    else canVol += item.litres;
                    regionVolumes[region] = (regionVolumes[region] || 0) + item.litres;
                }
            }
        });

        seasonalData.forEach(m => {
            const vol = m[targetYear] || 0;
            if (vol > maxMonthVol) { maxMonthVol = vol; peakMonthName = m.name; }
            if (vol > 0) activeMonths++;
        });

        let topRegionName = 'N/A';
        let topRegionVol = 0;
        Object.entries(regionVolumes).forEach(([r, v]) => {
            if (v > topRegionVol) { topRegionVol = v; topRegionName = r; }
        });

        const shareData = years.map(y => ({
            year: y,
            share: totalsByYear[y].total > 0 ? totalsByYear[y].style / totalsByYear[y].total : 0,
            volume: totalsByYear[y].style
        }));

        const targetVol = totalsByYear[targetYear]?.style || 0;
        const compareVol = (compareYear && totalsByYear[compareYear]) ? totalsByYear[compareYear].style : 0;
        const growth = compareVol > 0 ? (targetVol - compareVol) / compareVol : 0;
        const targetShare = totalsByYear[targetYear]?.total > 0 ? targetVol / totalsByYear[targetYear].total : 0;

        return { 
            seasonalData, shareData, hasHistory: !!priorYear,
            kpis: {
                targetYear, compareYear, volume: targetVol, growth, share: targetShare,
                peakMonth: peakMonthName, avgMonthly: activeMonths > 0 ? targetVol / activeMonths : 0,
                mix: { keg: kegVol, can: canVol, total: kegVol + canVol },
                topRegion: topRegionName, topRegionPct: targetVol > 0 ? topRegionVol / targetVol : 0
            }
        };
    }, [stats, selectedStyle, regionFilter, packFilter, viewHistorical, resolveStyle]);

    if (!stats) return <div className="p-10 text-center dark:text-gray-400">Loading...</div>;

    return (
        <div className="flex flex-col lg:flex-row h-[calc(100vh-140px)] -mt-2 gap-6 overflow-hidden">
            
            {/* LEFT: PRODUCT LIST SIDEBAR */}
            <div className="lg:w-1/4 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col overflow-hidden h-full">
                <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/30 space-y-3">
                    <div className="flex justify-between items-center">
                        <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">
                            {showHiddenList ? 'Hidden Products' : 'Product Library'}
                        </h3>
                        <div className="flex items-center gap-2">
                             {/* TOGGLE HIDDEN LIST */}
                             <button 
                                onClick={() => setShowHiddenList(!showHiddenList)}
                                className={`p-1.5 rounded-lg transition-colors ${showHiddenList ? 'bg-red-100 text-red-600' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}
                                title={showHiddenList ? "Back to Library" : "View Hidden Products"}
                            >
                                {showHiddenList ? <Icons.ArrowRight className="w-4 h-4"/> : <Icons.EyeOff className="w-4 h-4"/>}
                            </button>
                            <span className="text-[10px] bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full font-bold">{productList.length}</span>
                        </div>
                    </div>
                    
                    <div className="relative">
                        <Icons.Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400"/>
                        <input 
                            type="text" 
                            placeholder="Search..." 
                            className="w-full pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>

                    <div className="flex gap-2">
                        <select 
                            className="w-1/2 p-2 border border-gray-200 dark:border-gray-600 rounded-lg text-xs font-bold text-gray-700 dark:text-gray-300 outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700"
                            value={regionFilter}
                            onChange={e => setRegionFilter(e.target.value)}
                        >
                            <option value="All">All Regions</option>
                            <option value="Kootenays">Kootenays</option>
                            <option value="West & Okanagan">West & Okanagan</option>
                            <option value="Alberta/Other">Alberta/Other</option>
                        </select>
                        <select 
                            className="w-1/2 p-2 border border-gray-200 dark:border-gray-600 rounded-lg text-xs font-bold text-gray-700 dark:text-gray-300 outline-none focus:ring-2 focus:ring-blue-500 bg-white dark:bg-gray-700"
                            value={sortMode}
                            onChange={e => setSortMode(e.target.value)}
                        >
                            <option value="volume">Vol (High-Low)</option>
                            <option value="alpha">Name (A-Z)</option>
                        </select>
                    </div>
                </div>
                
                <div className="flex-1 overflow-y-auto p-2 space-y-1 bg-gray-50/30 dark:bg-gray-900/20">
                    {productList.map(p => (
                        <div 
                            key={p.name}
                            className={`p-2 rounded-lg cursor-pointer flex justify-between items-center transition-all group ${
                                selectedStyle === p.name && !showHiddenList
                                ? 'bg-blue-600 text-white shadow-md' 
                                : 'hover:bg-white dark:hover:bg-gray-700 hover:shadow-sm border border-transparent hover:border-gray-200 dark:hover:border-gray-600 text-gray-700 dark:text-gray-300'
                            }`}
                        >
                            {/* CLICK TO SELECT */}
                            <div 
                                className="flex-1 truncate font-bold text-sm pr-2 h-full flex items-center"
                                onClick={() => !showHiddenList && setSelectedStyle(p.name)}
                            >
                                {p.name}
                            </div>

                            <div className="flex items-center gap-3">
                                <div className={`text-xs font-bold ${selectedStyle === p.name && !showHiddenList ? 'text-blue-100' : 'text-gray-400 dark:text-gray-500'}`}>
                                    {formatLitres(p.volume)}
                                </div>
                                {/* HIDE/RESTORE BUTTON */}
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation(); // Don't select the row
                                        if (onToggleHidden) onToggleHidden(p.name);
                                    }}
                                    className={`p-1.5 rounded-md transition-all opacity-0 group-hover:opacity-100 ${
                                        showHiddenList 
                                        ? 'text-green-500 hover:bg-green-100' // Restore Icon Color
                                        : 'text-gray-400 hover:text-red-500 hover:bg-red-50' // Hide Icon Color
                                    }`}
                                    title={showHiddenList ? "Restore" : "Hide Product"}
                                >
                                    {showHiddenList ? <Icons.Check className="w-4 h-4"/> : <Icons.Trash className="w-4 h-4"/>}
                                </button>
                            </div>
                        </div>
                    ))}
                    {productList.length === 0 && (
                        <div className="p-8 text-center text-xs text-gray-400">
                            {showHiddenList ? "No hidden products found." : "No products match your search."}
                        </div>
                    )}
                </div>
            </div>

            {/* RIGHT: MAIN ANALYTICS (Only show if not looking at hidden list) */}
            <div className="lg:w-3/4 flex flex-col gap-6 overflow-y-auto pr-1 h-full pb-10">
                {!showHiddenList && analysis ? (
                    <>
                         {/* 1. Header Card */}
                        <div className="bg-white dark:bg-gray-800 p-5 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                            <div>
                                <h2 className="text-2xl font-extrabold text-gray-800 dark:text-white flex items-center">
                                    {selectedStyle}
                                    <span className="ml-3 text-xs font-medium text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded border border-gray-200 dark:border-gray-600">
                                        {packFilter === 'All' ? 'Mixed Formats' : packFilter}
                                    </span>
                                </h2>
                                <div className="text-sm text-gray-500 dark:text-gray-400 mt-1 flex items-center gap-2">
                                    <Icons.MapPin className="w-3 h-3"/> {regionFilter === 'All' ? 'All Markets' : regionFilter}
                                </div>
                            </div>
                            
                            <div className="flex items-center gap-3">
                                {/* HISTORY TOGGLE */}
                                <button 
                                    onClick={() => analysis?.hasHistory && setViewHistorical(!viewHistorical)}
                                    disabled={!analysis?.hasHistory}
                                    className={`flex items-center px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                                        !analysis?.hasHistory
                                        ? 'opacity-50 cursor-not-allowed bg-gray-50 dark:bg-gray-800 text-gray-400 border-gray-100 dark:border-gray-700'
                                        : viewHistorical 
                                            ? 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-700' 
                                            : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-200'
                                    }`}
                                >
                                    <Icons.History className="w-3 h-3 mr-2"/>
                                    {viewHistorical ? `Comparing ${analysis?.kpis.targetYear} vs ${analysis?.kpis.compareYear}` : 'Compare Previous Year'}
                                </button>

                                <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                                    {['All', 'Cans', 'Kegs'].map(type => (
                                        <button 
                                            key={type}
                                            onClick={() => setPackFilter(type)}
                                            className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${packFilter === type ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}
                                        >
                                            {type}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* 2. Scorecards */}
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                                <div className="text-xs font-bold text-gray-400 uppercase">Volume ({analysis.kpis.targetYear})</div>
                                <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">{formatLitres(analysis.kpis.volume)}</div>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                                <div className="text-xs font-bold text-gray-400 uppercase">Growth vs {analysis.kpis.compareYear || 'N/A'}</div>
                                <div className={`text-2xl font-extrabold mt-1 ${analysis.kpis.growth >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400'}`}>
                                    {analysis.kpis.compareYear ? (analysis.kpis.growth > 0 ? '+' : '') + formatPercent(analysis.kpis.growth) : '-'}
                                </div>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                                <div className="text-xs font-bold text-gray-400 uppercase">Avg Monthly</div>
                                <div className="text-2xl font-extrabold text-gray-800 dark:text-white mt-1">{formatLitres(analysis.kpis.avgMonthly)}</div>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                                <div className="text-xs font-bold text-gray-400 uppercase">Share ({analysis.kpis.targetYear})</div>
                                <div className="text-2xl font-extrabold text-purple-600 dark:text-purple-400 mt-1">{formatPercent(analysis.kpis.share)}</div>
                            </div>
                        </div>

                        {/* DEEP DIVE INSIGHTS */}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex justify-between gap-6">
                                <div className="flex-1 border-r border-gray-100 dark:border-gray-700 pr-6">
                                    <div className="flex items-center mb-2">
                                        <div className="p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg mr-3"><Icons.Sun className="w-5 h-5 text-blue-500"/></div>
                                        <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">Peak Month</h4>
                                    </div>
                                    <div className="text-2xl font-extrabold text-gray-800 dark:text-white">{analysis.kpis.peakMonth}</div>
                                </div>
                                <div className="flex-1">
                                    <div className="flex items-center mb-2">
                                        <div className="p-2 bg-green-50 dark:bg-green-900/20 rounded-lg mr-3"><Icons.MapPin className="w-5 h-5 text-green-500"/></div>
                                        <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">Top Market</h4>
                                    </div>
                                    <div className="text-2xl font-extrabold text-gray-800 dark:text-white">{analysis.kpis.topRegion}</div>
                                    <div className="text-xs text-green-600 dark:text-green-400 font-bold">{formatPercent(analysis.kpis.topRegionPct)} of vol</div>
                                </div>
                            </div>

                            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex items-center gap-6">
                                <div className="flex-1">
                                    <h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-3">Format Mix ({analysis.kpis.targetYear})</h4>
                                    <div className="space-y-3">
                                        <div>
                                            <div className="flex justify-between text-xs font-bold mb-1">
                                                <span className="text-gray-700 dark:text-gray-300">Kegs (Draft)</span>
                                                <span className="text-gray-900 dark:text-white">{formatLitres(analysis.kpis.mix.keg)}</span>
                                            </div>
                                            <div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                                <div className="h-full bg-blue-500" style={{width: `${analysis.kpis.mix.total > 0 ? (analysis.kpis.mix.keg/analysis.kpis.mix.total)*100 : 0}%`}}></div>
                                            </div>
                                        </div>
                                        <div>
                                            <div className="flex justify-between text-xs font-bold mb-1">
                                                <span className="text-gray-700 dark:text-gray-300">Cans (Pack)</span>
                                                <span className="text-gray-900 dark:text-white">{formatLitres(analysis.kpis.mix.can)}</span>
                                            </div>
                                            <div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                                                <div className="h-full bg-green-500" style={{width: `${analysis.kpis.mix.total > 0 ? (analysis.kpis.mix.can/analysis.kpis.mix.total)*100 : 0}%`}}></div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                <div className="h-20 w-20">
                                    <ResponsiveContainer>
                                        <PieChart>
                                            <Pie data={[
                                                {name: 'Keg', value: analysis.kpis.mix.keg},
                                                {name: 'Can', value: analysis.kpis.mix.can}
                                            ]} innerRadius={15} outerRadius={25} dataKey="value">
                                                <Cell fill="#3b82f6"/>
                                                <Cell fill="#22c55e"/>
                                            </Pie>
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                            </div>
                        </div>

                        {/* 3. Seasonal Curve Chart */}
                        <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 min-h-[350px] flex flex-col">
                            <div className="flex justify-between items-center mb-6">
                                <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase flex items-center">
                                    <Icons.TrendingUp className="w-4 h-4 mr-2 text-blue-500"/>
                                    Seasonal Trend (Volume)
                                </h4>
                                <div className="flex gap-4">
                                    {stats.years.map((y, i) => (
                                        <div key={y} className="flex items-center text-xs font-bold text-gray-600 dark:text-gray-300">
                                            <span className="w-2.5 h-2.5 rounded-full mr-1.5" style={{backgroundColor: YEAR_COLORS[stats.years.length - 1 - i] || '#ccc'}}></span>
                                            {y}
                                        </div>
                                    ))}
                                </div>
                            </div>
                            
                            <div className="flex-1">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={analysis?.seasonalData} margin={{ top: 5, right: 30, left: 10, bottom: 5 }}>
                                        <defs>
                                            <linearGradient id="colorCurrent" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#2563eb" stopOpacity={0.1}/>
                                                <stop offset="95%" stopColor="#2563eb" stopOpacity={0}/>
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" strokeOpacity={0.2} />
                                        <XAxis dataKey="name" tick={{fontSize: 11, fill: '#6b7280'}} axisLine={false} tickLine={false} />
                                        <YAxis tickFormatter={(v) => `${v}L`} width={40} tick={{fontSize:11, fill: '#6b7280'}} axisLine={false} tickLine={false} />
                                        <Tooltip 
                                            formatter={(value, name) => [formatLitres(value), `${name}`]} 
                                            contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px', fontSize:'12px'}}
                                            itemStyle={{color: '#fff'}}
                                        />
                                        {stats.years.map((year, i) => {
                                            const colorIndex = stats.years.length - 1 - i;
                                            const color = YEAR_COLORS[colorIndex] || '#9ca3af'; 
                                            const isCurrent = i === stats.years.length - 1;
                                            return (
                                                <Area 
                                                    key={year}
                                                    type="monotone" 
                                                    dataKey={year} 
                                                    stroke={color} 
                                                    strokeWidth={isCurrent ? 3 : 2}
                                                    fill={isCurrent ? "url(#colorCurrent)" : "none"}
                                                    dot={isCurrent ? { r: 4, strokeWidth: 0, fill: color } : false}
                                                    activeDot={{ r: 6 }}
                                                    connectNulls
                                                />
                                            );
                                        })}
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>

                        {/* 4. Market Share Bar Chart */}
                        <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col min-h-[250px]">
                            <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">Portfolio Share (% of Total Sales)</h4>
                            <div className="flex-1">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={analysis?.shareData}>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" strokeOpacity={0.2} />
                                        <XAxis dataKey="year" tick={{fontSize: 12, fontWeight: 'bold', fill: '#6b7280'}} axisLine={false} tickLine={false} />
                                        <YAxis tickFormatter={(v) => `${(v*100).toFixed(0)}%`} axisLine={false} tickLine={false} tick={{fontSize: 11, fill: '#6b7280'}} />
                                        <Tooltip 
                                            formatter={(val) => [formatPercent(val), 'Market Share']}
                                            cursor={{fill: 'rgba(255,255,255,0.1)'}}
                                            contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px', fontSize:'12px'}}
                                            itemStyle={{color: '#fff'}}
                                        />
                                        <Bar dataKey="share" radius={[4, 4, 0, 0]} barSize={50}>
                                            {analysis?.shareData.map((entry, index) => {
                                                const colorIndex = stats.years.length - 1 - index;
                                                return <Cell key={`cell-${index}`} fill={YEAR_COLORS[colorIndex] || '#9ca3af'} />;
                                            })}
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </>
                ) : (
                    // SHOW EMPTY STATE IF HIDDEN LIST IS ACTIVE AND NOTHING SELECTED
                    showHiddenList && (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400">
                             <Icons.EyeOff className="w-16 h-16 mb-4 text-gray-200"/>
                             <h3 className="text-lg font-bold text-gray-500">Managing Hidden Products</h3>
                             <p className="text-sm">Use the restore button <Icons.Check className="inline w-3 h-3 text-green-500"/> in the sidebar to bring products back.</p>
                        </div>
                    )
                )}
            </div>
        </div>
    );
};

export default ProductTrends;