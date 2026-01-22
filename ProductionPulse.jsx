import React, { useState, useMemo } from 'react';
import { 
    AreaChart, Area, CartesianGrid, XAxis, YAxis, 
    Tooltip, ResponsiveContainer, BarChart, Bar, Cell,
    PieChart, Pie, Legend 
} from 'recharts';
import * as GlobalIcons from './Icons'; // Renamed to avoid conflicts
import { MONTHS, COLORS } from '../constants';
import { formatLitres, formatPercent } from '../utils';

// --- INTERNAL ICONS (Safe Fallbacks) ---
// Defining these locally ensures the app won't crash if they are missing from your main Icons file
const EyeIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>
);
const EyeOffIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/></svg>
);
const ListIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" x2="21" y1="6" y2="6"/><line x1="8" x2="21" y1="12" y2="12"/><line x1="8" x2="21" y1="18" y2="18"/><line x1="3" x2="3.01" y1="6" y2="6"/><line x1="3" x2="3.01" y1="12" y2="12"/><line x1="3" x2="3.01" y1="18" y2="18"/></svg>
);
const CloseIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>
);

// --- 1. HELPER: Detect Package vs Draft ---
const isPackageFormat = (item) => {
    const product = (item.product || "").toLowerCase();
    const size = (item.size || "").toLowerCase();
    
    // Wholesale Formats
    if (size.includes('can') || size.includes('bottle') || size.includes('pack') || size.includes('flat')) return true;

    // Tasting Room Off-Sales
    if (item.isTastingRoom || item.customer === 'Tasting Room') {
        if (product.includes('4-pack') || 
            product.includes('6-pack') || 
            product.includes('flat') || 
            product.includes('crowler') || 
            product.includes('tall can') ||
            (product.includes('can') && !product.includes('cant')) 
        ) {
            return true;
        }
    }
    return false;
};

// --- 2. HELPER: Name Normalizer ---
const getCleanStyleName = (rawName, aliases) => {
    if (!rawName) return "Unknown";
    let name = rawName.trim();
    if (aliases && aliases[name]) return aliases[name];
    name = name.replace(/\b(1\.89L|946ml|473ml|355ml|20oz|16oz|12oz|400ml|glass|pint|sleeve|flight|taster|growler|howler|fill)\b/gi, '');
    name = name.replace(/\b(4-pack|6-pack|flat|keg|cask|can|bottle)\b/gi, '');
    name = name.replace(/\s+/g, ' ').replace(/-+$/, '').trim();
    return name;
};

const ProductionPulse = ({ stats, resolveStyle }) => {
    const [selectedStyleName, setSelectedStyleName] = useState(null);
    const [viewMode, setViewMode] = useState('units'); 
    const [showHidden, setShowHidden] = useState(false);

    // --- CATEGORY STATE ---
    const defaultCats = {
        "Blower Pow": "Core", "Icefields": "Core", "Thread the Needle": "Core",
        "Whitetooth Blonde": "Core", "Does It Go": "Core", "Session Ale": "Core",
        "Speed Metal": "Seasonal", "Bob Wingate": "Seasonal", "Sickbird": "Seasonal", 
        "Launch Pad": "Seasonal", "Directissima": "Seasonal", "Trepanation": "Seasonal",
        "Truth, Dare, Consequence": "Seasonal", "Psychonaut": "Seasonal"
    };

    const [categoryMap, setCategoryMap] = useState(() => {
        const saved = localStorage.getItem('whitetooth_style_cats');
        return saved ? { ...defaultCats, ...JSON.parse(saved) } : defaultCats;
    });

    const updateCategory = (styleName, newCat) => {
        const newMap = { ...categoryMap, [styleName]: newCat };
        setCategoryMap(newMap);
        localStorage.setItem('whitetooth_style_cats', JSON.stringify(newMap));
    };

    const [hiddenItems, setHiddenItems] = useState(() => {
        const saved = localStorage.getItem('whitetooth_hidden_production_items');
        return saved ? new Set(JSON.parse(saved)) : new Set();
    });

    const toggleHide = (name, e) => {
        e.stopPropagation();
        const newSet = new Set(hiddenItems);
        if (newSet.has(name)) newSet.delete(name);
        else newSet.add(name);
        setHiddenItems(newSet);
        localStorage.setItem('whitetooth_hidden_production_items', JSON.stringify([...newSet]));
    };

    // --- MONTH HEADERS ---
    const monthColumns = useMemo(() => {
        const m = [];
        const now = new Date();
        for(let i=0; i<3; i++) {
            const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
            m.push({ name: MONTHS[d.getMonth()], index: d.getMonth() });
        }
        return m;
    }, []);

    // --- ENGINE ---
    const productionData = useMemo(() => {
        if (!stats) return [];

        const day = 24 * 60 * 60 * 1000;
        const ninetyDaysAgo = stats.maxDate - (90 * day);
        const currentMonthIdx = new Date().getMonth();
        const currentSeasonalIndex = stats.seasonalityIndices[currentMonthIdx] || 1;

        const styleMap = {};

        stats.allItems.forEach(item => {
            let rootName = resolveStyle ? resolveStyle(item.style) : item.style;
            rootName = getCleanStyleName(rootName);

            if (!rootName || rootName === "Unknown" || rootName === "Merchandise" || rootName === "Food") return;

            if (!styleMap[rootName]) {
                styleMap[rootName] = { 
                    name: rootName, 
                    recentVol: 0, 
                    kegVol: 0, packVol: 0,
                    k50: 0, k30: 0,
                    prevYearVol: 0, currYearVol: 0,
                    history: Array(12).fill(0).map((_,i) => ({ monthIdx: i, val: 0 }))
                };
            }
            const s = styleMap[rootName];
            
            if (item.date > stats.maxDate - (365*day)) {
                s.history[item.month].val += item.litres;
                s.currYearVol += item.litres;
            } else if (item.date > stats.maxDate - (730*day)) {
                s.prevYearVol += item.litres;
            }

            if (item.date >= ninetyDaysAgo) {
                s.recentVol += item.litres;
                const isPack = isPackageFormat(item);
                const qty = item.quantity || 0;
                const size = (item.size || "").toLowerCase();
                const product = (item.product || "").toLowerCase();

                if (isPack) {
                    s.packVol += item.litres;
                } else {
                    s.kegVol += item.litres;
                    if (size.includes('50') || product.includes('50l')) s.k50 += qty;
                    else if (size.includes('30') || product.includes('30l')) s.k30 += qty;
                }
            }
        });

        const results = Object.values(styleMap).map(s => {
            const dailyRunRate = s.recentVol / 90;
            const totalVol = s.kegVol + s.packVol || 1;
            const draftShare = s.kegVol / totalVol;
            const packShare = s.packVol / totalVol;

            const totalKegs = s.k50 + s.k30 || 1;
            const share50 = totalKegs > 1 ? s.k50 / totalKegs : 0.6; 
            const share30 = totalKegs > 1 ? s.k30 / totalKegs : 0.4; 

            let cat = categoryMap[s.name];
            if (!cat) {
                if (s.name.includes('Blower') || s.name.includes('Ice') || s.name.includes('Blonde')) cat = 'Core';
                else cat = 'One-Off';
            }

            // Generate Monthly Forecasts (Next 6 Months)
            const monthlyForecasts = [];
            for (let i = 0; i < 6; i++) {
                const targetMonthIdx = (currentMonthIdx + i) % 12;
                const targetMonthName = MONTHS[targetMonthIdx];
                const seasonalFactor = (stats.seasonalityIndices[targetMonthIdx] || 1) / currentSeasonalIndex;
                
                const daysInMonth = new Date(new Date().getFullYear(), targetMonthIdx + 1, 0).getDate();
                const forecastedL = dailyRunRate * daysInMonth * seasonalFactor;

                const draftL = forecastedL * draftShare;
                const packL = forecastedL * packShare;

                monthlyForecasts.push({
                    month: targetMonthName,
                    totalL: forecastedL,
                    seasonalFactor: seasonalFactor,
                    k50: Math.ceil((draftL * share50) / 50),
                    k30: Math.ceil((draftL * share30) / 30),
                    flats: Math.ceil(packL / (0.473 * 24))
                });
            }

            const yoyGrowth = s.prevYearVol > 0 ? (s.currYearVol - s.prevYearVol) / s.prevYearVol : 0;

            return {
                ...s,
                category: cat,
                forecast90: monthlyForecasts.slice(0,3).reduce((a,b) => a + b.totalL, 0),
                draftShare,
                packShare,
                yoyGrowth,
                monthlyForecasts
            };
        });

        return results.sort((a,b) => b.recentVol - a.recentVol);
    }, [stats, resolveStyle, categoryMap]);

    // --- DEMAND SUMMARY ---
    const demandSummary = useMemo(() => {
        if (!productionData.length) return null;
        let coreTotal = 0;
        let seasonalTotal = 0;
        const currentMonthName = monthColumns[0].name;

        productionData.forEach(p => {
            if (hiddenItems.has(p.name)) return;
            const monthData = p.monthlyForecasts[0];
            if (p.category === 'Core') coreTotal += monthData.totalL;
            else if (p.category === 'Seasonal') seasonalTotal += monthData.totalL;
        });

        return { month: currentMonthName, core: coreTotal, seasonal: seasonalTotal };
    }, [productionData, hiddenItems, monthColumns]);

    // --- FILTER ---
    const filteredData = useMemo(() => {
        let data = productionData;
        if (!showHidden) {
            data = data.filter(d => !hiddenItems.has(d.name));
        }
        return data;
    }, [productionData, showHidden, hiddenItems]);

    const selectedStyle = useMemo(() => {
        return productionData.find(d => d.name === selectedStyleName) || null;
    }, [productionData, selectedStyleName]);

    if (!stats) return <div className="p-10 text-center text-gray-400">Loading Production Data...</div>;

    return (
        <div className="flex flex-col h-[calc(100vh-140px)] gap-6 pb-6">
            
            {/* DEMAND SUMMARY CARD */}
            {demandSummary && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 bg-white dark:bg-gray-800 p-4 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 animate-fade-in">
                    <div className="flex items-center">
                        <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-full mr-4 text-blue-600 dark:text-blue-400">
                            <GlobalIcons.Package className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase">{demandSummary.month} Core Demand</div>
                            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{(demandSummary.core / 100).toFixed(1)} <span className="text-sm text-gray-400 font-medium">hL</span></div>
                        </div>
                    </div>
                    <div className="flex items-center">
                        <div className="p-3 bg-green-50 dark:bg-green-900/30 rounded-full mr-4 text-green-600 dark:text-green-400">
                            <GlobalIcons.TrendingUp className="w-6 h-6" />
                        </div>
                        <div>
                            <div className="text-xs text-gray-500 dark:text-gray-400 font-bold uppercase">{demandSummary.month} Seasonal Demand</div>
                            <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{(demandSummary.seasonal / 100).toFixed(1)} <span className="text-sm text-gray-400 font-medium">hL</span></div>
                        </div>
                    </div>
                    {/* MINI CHART */}
                    <div className="h-16 w-full">
                        <ResponsiveContainer>
                            <BarChart layout="vertical" data={[{ name: 'Ratio', Core: demandSummary.core, Seasonal: demandSummary.seasonal }]}>
                                <XAxis type="number" hide />
                                <YAxis type="category" dataKey="name" hide />
                                <Tooltip cursor={{fill: 'transparent'}} formatter={(v) => formatLitres(v)} />
                                <Bar dataKey="Core" stackId="a" fill="#3b82f6" radius={[4, 0, 0, 4]} barSize={20} />
                                <Bar dataKey="Seasonal" stackId="a" fill="#10b981" radius={[0, 4, 4, 0]} barSize={20} />
                            </BarChart>
                        </ResponsiveContainer>
                        <div className="flex justify-between text-[10px] text-gray-400 px-1 mt-1">
                            <span>Core</span><span>Seasonal</span>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex flex-col lg:flex-row gap-6 flex-1 overflow-hidden">
                {/* LEFT: PRODUCTION TABLE */}
                <div className={`flex flex-col bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden transition-all duration-300 ${selectedStyle ? 'lg:w-6/12' : 'w-full'}`}>
                    <div className="p-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-900/50">
                        <div className="flex items-center gap-3">
                            <h2 className="text-sm font-bold text-gray-800 dark:text-white uppercase flex items-center">
                                <ListIcon className="w-4 h-4 mr-2 text-gray-500"/> Style Breakdown
                            </h2>
                            {hiddenItems.size > 0 && (
                                <button 
                                    onClick={() => setShowHidden(!showHidden)}
                                    className={`text-[10px] px-2 py-0.5 rounded border transition-colors ${showHidden ? 'bg-amber-100 text-amber-700 border-amber-200' : 'bg-gray-100 text-gray-500 border-gray-200'}`}
                                >
                                    {showHidden ? 'Hide Items' : `Show ${hiddenItems.size} Hidden`}
                                </button>
                            )}
                        </div>
                        <div className="flex bg-white dark:bg-gray-700 rounded-lg border border-gray-200 dark:border-gray-600 p-0.5">
                            <button onClick={()=>setViewMode('units')} className={`px-2 py-1 text-[10px] font-bold rounded ${viewMode==='units'?'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300':'text-gray-500 dark:text-gray-400'}`}>Units</button>
                            <button onClick={()=>setViewMode('hl')} className={`px-2 py-1 text-[10px] font-bold rounded ${viewMode==='hl'?'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300':'text-gray-500 dark:text-gray-400'}`}>hL</button>
                        </div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto">
                        <table className="min-w-full text-sm">
                            <thead className="bg-white dark:bg-gray-800 sticky top-0 z-10 shadow-sm border-b border-gray-100 dark:border-gray-700">
                                <tr className="text-[10px] text-gray-400 uppercase font-bold text-left">
                                    <th className="px-6 py-3">Product</th>
                                    {monthColumns.map(m => (
                                        <th key={m.name} className="px-2 py-3 text-right bg-gray-50/50 dark:bg-gray-700/30">{m.name}</th>
                                    ))}
                                    <th className="px-4 py-3 text-right">Category</th>
                                    <th className="px-2 py-3 w-8"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                {filteredData.map((row) => {
                                    const isSelected = selectedStyleName === row.name;
                                    const isHidden = hiddenItems.has(row.name);
                                    if (isHidden && !showHidden) return null;

                                    return (
                                        <tr 
                                            key={row.name} 
                                            onClick={() => setSelectedStyleName(row.name)}
                                            className={`cursor-pointer transition-colors group ${isSelected ? 'bg-blue-50 dark:bg-blue-900/20 border-l-4 border-l-blue-500' : 'hover:bg-gray-50 dark:hover:bg-gray-800 border-l-4 border-l-transparent'} ${isHidden ? 'opacity-50 grayscale' : ''}`}
                                        >
                                            <td className="px-6 py-3">
                                                <div className="font-bold text-gray-800 dark:text-white text-xs md:text-sm">{row.name}</div>
                                                <div className="text-[10px] text-gray-400 mt-0.5">{(row.draftShare * 100).toFixed(0)}% Draft / {(row.packShare * 100).toFixed(0)}% Pack</div>
                                            </td>
                                            {row.monthlyForecasts.slice(0,3).map((f, i) => (
                                                <td key={i} className="px-2 py-3 text-right text-xs">
                                                    {viewMode === 'hl' ? (
                                                        <span className="font-mono text-gray-700 dark:text-gray-300">{(f.totalL/100).toFixed(1)}</span>
                                                    ) : (
                                                        <div className="flex flex-col items-end gap-0.5">
                                                            {f.k50 > 0 && <span className="text-[9px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-900/30 px-1 rounded">{f.k50} Kegs</span>}
                                                            {f.flats > 0 && <span className="text-[9px] font-bold text-green-600 bg-green-50 dark:bg-green-900/30 px-1 rounded">{f.flats} Flats</span>}
                                                            {f.k50 === 0 && f.flats === 0 && <span className="text-gray-300">-</span>}
                                                        </div>
                                                    )}
                                                </td>
                                            ))}
                                            <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                                                <select 
                                                    value={row.category} 
                                                    onChange={(e) => updateCategory(row.name, e.target.value)} 
                                                    className="text-[10px] font-bold uppercase py-1 px-1 rounded border outline-none cursor-pointer bg-white text-gray-500 border-gray-200 hover:bg-gray-50"
                                                >
                                                    <option value="Core">Core</option>
                                                    <option value="Seasonal">Seas</option>
                                                    <option value="One-Off">One</option>
                                                </select>
                                            </td>
                                            <td className="px-2 py-3 text-center" onClick={(e) => toggleHide(row.name, e)}>
                                                <button className={`p-1 rounded hover:bg-gray-200 dark:hover:bg-gray-700 ${isHidden ? 'text-amber-500' : 'text-gray-300 hover:text-gray-500'}`}>
                                                    {isHidden ? <EyeOffIcon className="w-3 h-3"/> : <EyeIcon className="w-3 h-3"/>}
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* RIGHT: DETAIL PANEL */}
                {selectedStyle ? (
                    <div className="lg:w-6/12 bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 flex flex-col h-full animate-fade-in overflow-hidden">
                        <div className="p-5 border-b border-gray-100 dark:border-gray-700 flex justify-between items-start bg-gray-50 dark:bg-gray-900/50">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <div className={`text-[10px] font-bold px-2 py-0.5 rounded text-white ${selectedStyle.yoyGrowth >= 0 ? 'bg-green-500' : 'bg-red-500'}`}>
                                        YoY {selectedStyle.yoyGrowth > 0 ? '+' : ''}{(selectedStyle.yoyGrowth*100).toFixed(0)}%
                                    </div>
                                    <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Product Intelligence</div>
                                </div>
                                <h2 className="text-2xl font-extrabold text-gray-900 dark:text-white leading-none">{selectedStyle.name}</h2>
                            </div>
                            <button onClick={() => setSelectedStyleName(null)} className="text-gray-400 hover:text-gray-600"><CloseIcon className="w-6 h-6"/></button>
                        </div>

                        <div className="p-6 space-y-6 overflow-y-auto flex-1">
                            <div className="grid grid-cols-3 gap-4 text-center bg-gray-50 dark:bg-gray-700/20 p-4 rounded-xl border border-gray-100 dark:border-gray-700">
                                <div>
                                    <div className="text-[10px] text-gray-500 uppercase font-bold">Run Rate (90d)</div>
                                    <div className="text-lg font-bold text-gray-900 dark:text-white">{formatLitres(selectedStyle.recentVol/3)}<span className="text-[10px] text-gray-400 font-normal">/mo</span></div>
                                </div>
                                <div className="flex flex-col justify-center items-center">
                                    <span className="text-[10px] text-gray-400 mb-1">Seasonality</span>
                                    <span className="font-mono font-bold text-blue-500 text-xs">Adjusted</span>
                                </div>
                                <div>
                                    <div className="text-[10px] text-blue-600 dark:text-blue-400 uppercase font-bold">Next 90 Days</div>
                                    <div className="text-xl font-extrabold text-blue-700 dark:text-blue-300">{formatLitres(selectedStyle.forecast90)}</div>
                                </div>
                            </div>

                            <div className="p-4 border border-green-100 dark:border-green-900/50 bg-green-50/30 dark:bg-green-900/10 rounded-xl">
                                <h4 className="text-xs font-bold text-green-700 dark:text-green-400 uppercase mb-3 flex items-center"><GlobalIcons.Package className="w-3 h-3 mr-1"/> Packaging Requirements (Next 90d)</h4>
                                <div className="grid grid-cols-3 gap-4 text-center">
                                    <div className="bg-white dark:bg-gray-800 p-2 rounded-lg border border-green-100 dark:border-green-900/30 shadow-sm"><div className="text-lg font-extrabold text-gray-800 dark:text-white">{(selectedStyle.monthlyForecasts.slice(0,3).reduce((a,b)=>a+b.flats,0) * 24).toLocaleString()}</div><div className="text-[9px] text-gray-500 uppercase font-bold">Cans / Labels</div></div>
                                    <div className="bg-white dark:bg-gray-800 p-2 rounded-lg border border-green-100 dark:border-green-900/30 shadow-sm"><div className="text-lg font-extrabold text-gray-800 dark:text-white">{Math.ceil(selectedStyle.monthlyForecasts.slice(0,3).reduce((a,b)=>a+b.flats,0) * 4).toLocaleString()}</div><div className="text-[9px] text-gray-500 uppercase font-bold">4-Pk Carriers</div></div>
                                    <div className="bg-white dark:bg-gray-800 p-2 rounded-lg border border-green-100 dark:border-green-900/30 shadow-sm"><div className="text-lg font-extrabold text-gray-800 dark:text-white">{selectedStyle.monthlyForecasts.slice(0,3).reduce((a,b)=>a+b.flats,0).toLocaleString()}</div><div className="text-[9px] text-gray-500 uppercase font-bold">Case Trays</div></div>
                                </div>
                            </div>

                            <div className="p-4 border border-blue-100 dark:border-blue-900/50 bg-blue-50/30 dark:bg-blue-900/10 rounded-xl">
                                <h4 className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase mb-3 flex items-center"><GlobalIcons.Settings className="w-3 h-3 mr-1"/> Brewhouse Load</h4>
                                <div className="flex justify-between items-center text-sm px-2"><span className="text-gray-600 dark:text-gray-300">Total Volume Needed:</span><span className="font-bold font-mono text-gray-900 dark:text-white">{(selectedStyle.forecast90/100).toFixed(1)} hL</span></div>
                                <div className="mt-2 text-xs text-gray-500 dark:text-gray-400 text-center bg-white dark:bg-gray-800 p-2 rounded border border-blue-100 dark:border-blue-900/30">Equivalent to <span className="font-bold text-blue-600 dark:text-blue-400">{Math.ceil(selectedStyle.forecast90 / 2000)}</span> turns on a 20hL System</div>
                            </div>

                            <div className="h-40 w-full bg-white dark:bg-gray-800 rounded-lg border border-gray-100 dark:border-gray-700 p-2 shadow-sm">
                                <h4 className="text-[10px] font-bold text-gray-400 uppercase mb-1">Seasonal Demand Curve</h4>
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={selectedStyle.monthlyForecasts}>
                                        <defs><linearGradient id="colorCurve" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4}/><stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/></linearGradient></defs>
                                        <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.2}/>
                                        <XAxis dataKey="month" tick={{fontSize:10}} axisLine={false} tickLine={false}/>
                                        <Tooltip contentStyle={{fontSize:'11px', borderRadius:'8px'}}/>
                                        <Area type="monotone" dataKey="totalL" stroke="#2563eb" strokeWidth={2} fill="url(#colorCurve)" name="Litres"/>
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="hidden lg:flex lg:w-6/12 bg-gray-50 dark:bg-gray-800/50 border-2 border-dashed border-gray-200 dark:border-gray-700 rounded-xl items-center justify-center text-center p-8">
                        <div className="max-w-xs">
                            <div className="bg-white dark:bg-gray-800 p-4 rounded-full shadow-sm inline-block mb-4"><GlobalIcons.Package className="w-8 h-8 text-blue-300 dark:text-blue-500"/></div>
                            <h3 className="text-sm font-bold text-gray-600 dark:text-gray-300">Select a Product</h3>
                            <p className="text-xs text-gray-400 mt-2 leading-relaxed">View packaging needs, material requirements, and brewing targets.</p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProductionPulse;