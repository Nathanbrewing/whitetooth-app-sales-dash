import React, { useState, useMemo, useEffect } from 'react';
import { BarChart, Bar, AreaChart, Area, ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import * as Icons from './Icons';
import { formatCurrency, formatLitres, formatPercent } from '../utils';
import { MONTHS } from '../constants';

const OverviewStatsCards = ({ stats, targetPct = 0.15, setTargetPct, alerts, dismissAlert, onAlertClick }) => {
    const [activeCard, setActiveCard] = useState(null); 
    
    // --- 1. ROBUST YEAR SELECTION ---
    const latestDataYear = useMemo(() => {
        if (stats && stats.years && stats.years.length > 0) {
            return Math.max(...stats.years);
        }
        return new Date().getFullYear();
    }, [stats]);

    const [selectedYear, setSelectedYear] = useState(latestDataYear);

    // Force update when new data is uploaded
    useEffect(() => {
        if (selectedYear !== latestDataYear) {
            setSelectedYear(latestDataYear);
        }
    }, [latestDataYear]);

    const prevYear = selectedYear - 1;

    // --- 2. METRICS (Dynamic YTD Calculation) ---
    const metrics = useMemo(() => {
        if (!stats) return { rev: 0, vol: 0, cust: 0, isYTD: false };

        // 1. Determine "Today" in the dataset context
        const maxDateVal = Math.max(...stats.allInvoices.map(i => i.date));
        const maxDate = new Date(maxDateVal);
        
        // 2. Check if selected year is the "current" partial year
        const isYTDMode = selectedYear === maxDate.getFullYear();

        // 3. Helper to filter previous year data to same date range
        const isWithinYTD = (timestamp) => {
            if (!isYTDMode) return true; // Use full data for past complete years
            const d = new Date(timestamp);
            // Compare Month
            if (d.getMonth() < maxDate.getMonth()) return true;
            // Compare Day if same Month
            if (d.getMonth() === maxDate.getMonth() && d.getDate() <= maxDate.getDate()) return true;
            return false;
        };

        // 4. Calculate Current Totals (Always Full for the selected year)
        const currentItems = stats.allItems.filter(i => i.year === selectedYear);
        const currentInvoices = stats.allInvoices.filter(i => i.year === selectedYear);
        
        const currTotalRev = currentInvoices.reduce((a,b) => a + b.subtotal, 0);
        const currTotalVol = currentItems.reduce((a,b) => a + b.litres, 0);
        const currCustomers = new Set(currentInvoices.map(i => i.customer)).size;

        let prevTotalRev = 0, prevTotalVol = 0, prevCustomers = 0;

        // 5. Calculate Previous Totals (With YTD Filter)
        if (stats.years.includes(prevYear)) {
            const prevItems = stats.allItems.filter(i => i.year === prevYear && isWithinYTD(i.date));
            const prevInvoices = stats.allInvoices.filter(i => i.year === prevYear && isWithinYTD(i.date));
            
            prevTotalRev = prevInvoices.reduce((a,b) => a + b.subtotal, 0);
            prevTotalVol = prevItems.reduce((a,b) => a + b.litres, 0);
            prevCustomers = new Set(prevInvoices.map(i => i.customer)).size;
        }
        
        const calcGrowth = (curr, prev) => prev > 0 ? (curr - prev) / prev : 0;
        
        return { 
            rev: currTotalRev, 
            vol: currTotalVol, 
            cust: currCustomers, 
            revGrowth: calcGrowth(currTotalRev, prevTotalRev), 
            volGrowth: calcGrowth(currTotalVol, prevTotalVol), 
            custGrowth: calcGrowth(currCustomers, prevCustomers),
            isYTD: isYTDMode
        };
    }, [stats, selectedYear, prevYear]);

    // --- 3. DRILL DOWN DATA ---
    const topLists = useMemo(() => {
        if (!stats) return { products: [], cities: [], newCustomers: [], totalStyles: 0 };

        const productMap = {};
        stats.allItems.filter(i => i.year === selectedYear).forEach(i => { 
            productMap[i.style] = (productMap[i.style] || 0) + i.litres; 
        });

        const totalStyles = Object.keys(productMap).length;

        const products = Object.entries(productMap)
            .map(([name, litres]) => ({ name, litres, pct: litres / (metrics.vol || 1) }))
            .sort((a, b) => b.litres - a.litres)
            .slice(0, 5);

        const cityMap = {};
        stats.allInvoices.filter(i => i.year === selectedYear).forEach(i => { 
            cityMap[i.city] = (cityMap[i.city] || 0) + i.subtotal; 
        });
        const cities = Object.entries(cityMap)
            .map(([name, val]) => ({ name, value: val }))
            .sort((a, b) => b.value - a.value)
            .slice(0, 5);
            
        const newCustomers = [];
        const existingCustomers = new Set();
        stats.allInvoices.forEach(inv => { if (inv.year < selectedYear) existingCustomers.add(inv.customer); });
        
        const currentCusts = new Set(stats.allInvoices.filter(i => i.year === selectedYear).map(i => i.customer));
        
        currentCusts.forEach(custName => { 
            if (!existingCustomers.has(custName)) { 
                const rev = stats.allInvoices
                    .filter(i => i.year === selectedYear && i.customer === custName)
                    .reduce((sum, inv) => sum + inv.subtotal, 0);
                newCustomers.push({ name: custName, value: rev }); 
            }
        });
        
        return { products, cities, newCustomers: newCustomers.sort((a,b) => b.value - a.value), totalStyles };
    }, [stats, selectedYear, metrics.vol]);

    // --- 4. CHART DATA ENGINE ---
    const chartData = useMemo(() => {
        if (!stats) return [];

        const currentYear = selectedYear;
        const baselineYear = prevYear;
        
        const monthlyTotals = {};
        stats.allInvoices.forEach(inv => {
            const key = `${inv.year}-${inv.month}`;
            if (!monthlyTotals[key]) monthlyTotals[key] = { rev: 0, vol: 0 };
            monthlyTotals[key].rev += inv.subtotal;
        });
        
        stats.allItems.forEach(item => {
            const key = `${item.year}-${item.month}`;
            if (!monthlyTotals[key]) monthlyTotals[key] = { rev: 0, vol: 0 };
            monthlyTotals[key].vol += item.litres;
        });

        const maxDateVal = Math.max(...stats.allInvoices.map(i => i.date));
        const currentMonthIndex = new Date(maxDateVal).getMonth();
        const currentDataYear = new Date(maxDateVal).getFullYear();

        const historyData = [];
        stats.years.filter(y => y < currentYear).forEach(y => {
            MONTHS.forEach((m, idx) => {
                const key = `${y}-${idx}`;
                if (monthlyTotals[key]) {
                    historyData.push({
                        label: `${m.slice(0,3)} '${y.toString().slice(2)}`,
                        year: y,
                        monthIndex: idx,
                        revenue: monthlyTotals[key].rev,
                        litres: monthlyTotals[key].vol,
                        targetRevenue: null
                    });
                }
            });
        });

        const currentYearData = MONTHS.map((monthName, mIndex) => {
            const key = `${currentYear}-${mIndex}`;
            const baseKey = `${baselineYear}-${mIndex}`;
            const isFuture = (currentYear > currentDataYear) || (currentYear === currentDataYear && mIndex > currentMonthIndex);
            
            const actualRev = monthlyTotals[key] ? monthlyTotals[key].rev : 0;
            const actualVol = monthlyTotals[key] ? monthlyTotals[key].vol : 0;
            const baseRev = monthlyTotals[baseKey] ? monthlyTotals[baseKey].rev : 0;
            const targetRev = baseRev > 0 ? baseRev * (1 + targetPct) : null;

            return { 
                label: `${monthName.slice(0,3)} '${currentYear.toString().slice(2)}`, 
                year: currentYear, 
                monthIndex: mIndex, 
                revenue: isFuture ? null : actualRev, 
                litres: isFuture ? null : actualVol, 
                targetRevenue: targetRev, 
                baselineRev: baseRev 
            };
        });

        return [...historyData, ...currentYearData];
    }, [stats, targetPct, selectedYear, prevYear]);

    // --- 5. PROJECTION TABLE ---
    const projectionTable = useMemo(() => {
        return chartData.filter(d => d.year === selectedYear).map(d => ({
            name: d.label.split(' ')[0], 
            baseline: d.baselineRev || 0, 
            target: d.targetRevenue || 0, 
            actual: d.revenue
        }));
    }, [chartData, selectedYear]);

    const topProduct = topLists.products[0] || { name: 'N/A', pct: 0, litres: 0 };
    
    const mix = useMemo(() => {
        let kegL = 0, packL = 0;
        stats.allItems.filter(i => i.year === selectedYear).forEach(i => {
            const size = (i.size || "").toLowerCase();
            const prod = (i.product || "").toLowerCase();
            if (size.includes('keg') || size.includes('20') || size.includes('30') || size.includes('50')) {
                kegL += i.litres;
            } else if (size.includes('can') || size.includes('pack') || prod.includes('4-pack') || prod.includes('can')) {
                packL += i.litres;
            } else {
                kegL += i.litres;
            }
        });
        const total = kegL + packL || 1;
        return { kegPct: kegL/total, packPct: packL/total };
    }, [stats, selectedYear]);

    const GrowthBadge = ({ val, isYTD }) => (
        <span className={`text-xs font-bold px-1.5 py-0.5 rounded ml-2 ${val >= 0 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'}`}>
            {val >= 0 ? '↑' : '↓'} {formatPercent(Math.abs(val))} {isYTD && <span className="opacity-70 text-[9px] ml-0.5">YTD</span>}
        </span>
    );

    if (!stats) return <div className="p-8 text-center text-gray-400">Loading Overview...</div>;

    return (
        <div className="space-y-6">
            {/* ALERTS */}
            {alerts && alerts.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-2">
                    {alerts.map(alert => (
                        <div key={alert.id} className={`p-4 rounded-lg border flex items-start justify-between shadow-sm dark:bg-gray-800 ${alert.type === 'danger' ? 'bg-red-50 border-red-200 dark:border-red-900/50' : alert.type === 'warning' ? 'bg-amber-50 border-amber-200 dark:border-amber-900/50' : 'bg-green-50 border-green-200 dark:border-green-900/50'}`}>
                            <div className="flex items-start cursor-pointer" onClick={() => onAlertClick(alert.cust)}>
                                <div className={`mt-0.5 mr-3 ${alert.type === 'danger' ? 'text-red-500' : alert.type === 'warning' ? 'text-amber-500' : 'text-green-500'}`}><Icons.AlertCircle className="w-5 h-5"/></div>
                                <div><h4 className={`text-sm font-bold ${alert.type === 'danger' ? 'text-red-800 dark:text-red-300' : alert.type === 'warning' ? 'text-amber-800 dark:text-amber-300' : 'text-green-800 dark:text-green-300'}`}>{alert.text}</h4><p className={`text-xs ${alert.type === 'danger' ? 'text-red-600 dark:text-red-400' : alert.type === 'warning' ? 'text-amber-600 dark:text-amber-400' : 'text-green-600 dark:text-green-400'}`}>{alert.sub}</p></div>
                            </div>
                            <button onClick={() => dismissAlert(alert.id)} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"><Icons.X className="w-4 h-4"/></button>
                        </div>
                    ))}
                </div>
            )}

            {/* HEADER */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl font-bold text-gray-800 dark:text-white">Business Overview</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400">Data for <span className="font-bold text-gray-800 dark:text-gray-200">{selectedYear}</span></p>
                </div>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2 bg-white dark:bg-gray-800 px-3 py-1.5 border border-gray-200 dark:border-gray-700 rounded-lg shadow-sm">
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">Target</span>
                        <input type="range" min="-0.10" max="0.50" step="0.01" value={targetPct} onChange={(e) => setTargetPct(parseFloat(e.target.value))} className="w-20 accent-blue-600 cursor-pointer h-1"/>
                        <span className="text-xs font-bold text-blue-600 dark:text-blue-400 w-10 text-right">{(targetPct * 100).toFixed(0)}%</span>
                    </div>
                    <div className="flex items-center space-x-1 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg p-1 shadow-sm">
                        {stats.years.map(year => (
                            <button key={year} onClick={() => setSelectedYear(year)} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${selectedYear === year ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700'}`}>{year}</button>
                        ))}
                    </div>
                </div>
            </div>

            {/* CARDS */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                <div onClick={() => setActiveCard(activeCard === 'volume' ? null : 'volume')} className={`bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border cursor-pointer transition-all hover:shadow-md ${activeCard === 'volume' ? 'ring-2 ring-blue-500 border-blue-500' : 'border-gray-100 dark:border-gray-700'}`}>
                    <div className="flex justify-between items-start mb-4">
                        <div>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{selectedYear} Volume</p>
                            <div className="flex items-center mt-1">
                                <h3 className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatLitres(metrics.vol)}</h3>
                                {prevYear && <GrowthBadge val={metrics.volGrowth} isYTD={metrics.isYTD} />}
                            </div>
                        </div>
                        <div className={`p-2 rounded-lg transition-colors ${activeCard === 'volume' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'}`}><Icons.Package className="w-5 h-5" /></div>
                    </div>
                    <div className="mb-2"><div className="flex justify-between text-xs font-bold text-gray-600 dark:text-gray-400 mb-1"><span>Kegs ({formatPercent(mix.kegPct)})</span><span>Cans ({formatPercent(mix.packPct)})</span></div><div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden flex"><div className="h-full bg-blue-600" style={{ width: `${mix.kegPct * 100}%` }}></div><div className="h-full bg-cyan-400" style={{ width: `${mix.packPct * 100}%` }}></div></div></div>
                </div>

                <div onClick={() => setActiveCard(activeCard === 'revenue' ? null : 'revenue')} className={`bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border cursor-pointer transition-all hover:shadow-md ${activeCard === 'revenue' ? 'ring-2 ring-green-500 border-green-500' : 'border-gray-100 dark:border-gray-700'}`}>
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{selectedYear} Revenue</p>
                            <div className="flex items-center mt-1">
                                <h3 className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatCurrency(metrics.rev)}</h3>
                                {prevYear && <GrowthBadge val={metrics.revGrowth} isYTD={metrics.isYTD} />}
                            </div>
                        </div>
                        <div className={`p-2 rounded-lg transition-colors ${activeCard === 'revenue' ? 'bg-green-600 text-white' : 'bg-green-50 text-green-600 dark:bg-green-900/30 dark:text-green-400'}`}><Icons.TrendingUp className="w-5 h-5" /></div>
                    </div>
                </div>

                <div onClick={() => setActiveCard(activeCard === 'customers' ? null : 'customers')} className={`bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border cursor-pointer transition-all hover:shadow-md ${activeCard === 'customers' ? 'ring-2 ring-purple-500 border-purple-500' : 'border-gray-100 dark:border-gray-700'}`}>
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{selectedYear} Active</p>
                            <div className="flex items-center mt-1">
                                <h3 className="text-2xl font-extrabold text-gray-900 dark:text-white">{metrics.cust}</h3>
                                {prevYear && <GrowthBadge val={metrics.custGrowth} isYTD={metrics.isYTD} />}
                            </div>
                        </div>
                        <div className={`p-2 rounded-lg transition-colors ${activeCard === 'customers' ? 'bg-purple-600 text-white' : 'bg-purple-50 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400'}`}><Icons.Users className="w-5 h-5" /></div>
                    </div>
                    <div className="mt-4 pt-4 border-t border-gray-50 dark:border-gray-700 flex items-center justify-between"><div><div className="text-[10px] text-gray-400 uppercase">New Accounts</div><div className="text-sm font-bold text-green-600 dark:text-green-400">+{topLists.newCustomers.length}</div></div><div className="text-right"><div className="text-[10px] text-gray-400 uppercase">Returning</div><div className="text-sm font-bold text-blue-600 dark:text-blue-400">{metrics.cust - topLists.newCustomers.length}</div></div></div>
                </div>

                {/* TOP SELLER CARD */}
                <div onClick={() => setActiveCard(activeCard === 'product' ? null : 'product')} className={`bg-white dark:bg-gray-800 p-5 rounded-2xl shadow-sm border cursor-pointer transition-all hover:shadow-md ${activeCard === 'product' ? 'ring-2 ring-amber-500 border-amber-500' : 'border-gray-100 dark:border-gray-700'}`}>
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">{selectedYear} Top Seller</p>
                            <h3 className="text-lg font-extrabold text-gray-900 dark:text-white mt-1 truncate max-w-[140px]" title={topProduct.name}>
                                {topProduct.name}
                            </h3>
                        </div>
                        <div className={`p-2 rounded-lg transition-colors ${activeCard === 'product' ? 'bg-amber-600 text-white' : 'bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'}`}>
                            <Icons.Beer className="w-5 h-5" />
                        </div>
                    </div>
                    
                    <div className="mt-2">
                        <div className="flex justify-between text-xs mb-1 text-gray-500 dark:text-gray-400">
                            <span className="font-bold text-gray-700 dark:text-gray-300">{formatLitres(topProduct.litres)}</span>
                            <span className="text-amber-600 dark:text-amber-400 font-bold">{formatPercent(topProduct.pct)} share</span>
                        </div>
                        <div className="w-full h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden mb-3">
                            <div className={`h-full ${topProduct.pct > 0.5 ? 'bg-red-500' : 'bg-amber-500'}`} style={{ width: `${topProduct.pct * 100}%` }}></div>
                        </div>
                        
                        <div className="border-t border-gray-100 dark:border-gray-700 pt-2 flex items-center justify-between">
                            <span className="text-[10px] text-gray-400 uppercase font-bold">Portfolio Depth</span>
                            <span className="text-xs font-extrabold text-gray-800 dark:text-white bg-gray-100 dark:bg-gray-700 px-2 py-0.5 rounded-full">{topLists.totalStyles} Styles</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* EXPANDED DRILL DOWN */}
            {activeCard && (
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-lg border border-gray-200 dark:border-gray-700 overflow-hidden animate-fade-in relative">
                    <button onClick={() => setActiveCard(null)} className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"><Icons.X className="w-5 h-5"/></button>
                    {activeCard === 'volume' && (<div className="p-6"><h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center"><Icons.Package className="w-5 h-5 mr-2 text-blue-500"/> Volume Analysis</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-6"><div className="h-64"><ResponsiveContainer width="100%" height="100%"><BarChart data={chartData.filter(d=>d.year==selectedYear)}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151"/><XAxis dataKey="label" tick={{fontSize:10, fill:'#9ca3af' }}/><YAxis tickFormatter={(v)=>`${v/1000}k`} tick={{fill:'#9ca3af'}}/><Tooltip contentStyle={{backgroundColor: '#fff', borderRadius: '8px', color: '#000' }}/><Bar dataKey="litres" fill="#3b82f6" radius={[4,4,0,0]}/></BarChart></ResponsiveContainer></div><div><h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2">Top Styles</h4><table className="min-w-full text-sm text-gray-700 dark:text-gray-300"><tbody>{topLists.products.map((p,i)=>(<tr key={i} className="border-b dark:border-gray-700 last:border-0"><td className="py-2">{p.name}</td><td className="py-2 text-right">{formatLitres(p.litres)}</td></tr>))}</tbody></table></div></div></div>)}
                    {activeCard === 'revenue' && (<div className="p-6"><h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center"><Icons.TrendingUp className="w-5 h-5 mr-2 text-green-500"/> Revenue Analysis</h3><div className="grid grid-cols-1 md:grid-cols-2 gap-6"><div className="h-64"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chartData.filter(d=>d.year==selectedYear)}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151"/><XAxis dataKey="label" tick={{fontSize:10, fill:'#9ca3af' }}/><YAxis tickFormatter={(v)=>`${v/1000}k`} tick={{fill:'#9ca3af'}}/><Tooltip contentStyle={{backgroundColor: '#fff', borderRadius: '8px', color: '#000' }}/><Area type="monotone" dataKey="revenue" stroke="#10b981" fill="#d1fae5"/></AreaChart></ResponsiveContainer></div><div><h4 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase mb-2">Top Cities</h4><div className="space-y-2">{topLists.cities.map((c,i)=>(<div key={i} className="flex justify-between p-2 bg-gray-50 dark:bg-gray-700 rounded"><span className="text-sm font-bold text-gray-800 dark:text-gray-200">{c.name}</span><span className="text-green-600 dark:text-green-400 font-bold">{formatCurrency(c.value)}</span></div>))}</div></div></div></div>)}
                    {activeCard === 'customers' && (<div className="p-6"><h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4">New Customers</h3><div className="overflow-y-auto max-h-[300px]"><table className="min-w-full text-gray-700 dark:text-gray-300"><tbody>{topLists.newCustomers.map((c,i)=>(<tr key={i}><td className="py-2">{c.name}</td><td className="py-2 text-right font-bold text-green-600 dark:text-green-400">{formatCurrency(c.value)}</td></tr>))}</tbody></table></div></div>)}
                    {activeCard === 'product' && (<div className="p-6"><h3 className="text-lg font-bold text-gray-800 dark:text-white mb-4">Product Mix</h3><div className="space-y-4">{topLists.products.map((p,i)=>(<div key={i}><div className="flex justify-between text-sm text-gray-700 dark:text-gray-300"><span className="font-bold">{p.name}</span><span>{formatPercent(p.pct)}</span></div><div className="w-full h-2 bg-gray-100 dark:bg-gray-700 rounded-full"><div className="h-full bg-amber-500" style={{width:`${p.pct*100}%`}}></div></div></div>))}</div></div>)}
                </div>
            )}

            {/* CHART */}
            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold text-gray-800 dark:text-white">Monthly Performance Trend</h3>
                    <div className="flex items-center space-x-4 text-xs font-bold text-gray-600 dark:text-gray-400">
                        <span className="flex items-center"><span className="w-3 h-3 rounded-sm bg-blue-500 mr-2"></span> Vol (L)</span>
                        <span className="flex items-center"><span className="w-3 h-3 rounded-full bg-green-500 mr-2"></span> Rev ($)</span>
                        <span className="flex items-center"><span className="w-3 h-3 rounded-full border border-amber-500 border-dashed mr-2"></span> Target</span>
                    </div>
                </div>
                <div className="h-80 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" />
                            <XAxis dataKey="label" minTickGap={30} tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                            <YAxis yAxisId="left" domain={[0, 'auto']} tickFormatter={(v) => `${v/1000}k L`} tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                            <YAxis yAxisId="right" orientation="right" domain={[0, 'auto']} tickFormatter={(v) => `$${v/1000}k`} tick={{ fontSize: 10, fill: '#9ca3af' }} axisLine={false} tickLine={false} />
                            <Tooltip 
                                formatter={(val, name) => [name==='litres'?formatLitres(val):formatCurrency(val), name]}
                                contentStyle={{backgroundColor: '#fff', borderRadius: '8px', color: '#000', border: 'none', boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)' }}
                            />
                            <Bar yAxisId="left" dataKey="litres" fill="#3b82f6" radius={[4, 4, 0, 0]} maxBarSize={40} />
                            <Line yAxisId="right" type="monotone" dataKey="targetRevenue" stroke="#d97706" strokeWidth={2} strokeDasharray="5 5" dot={false} connectNulls={true} />
                            <Line yAxisId="right" type="monotone" dataKey="revenue" stroke="#10b981" strokeWidth={3} dot={{ r: 4, fill: '#10b981', strokeWidth: 2, stroke: '#fff' }} connectNulls={false} />
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* TABLE */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-50 dark:border-gray-700 flex justify-between items-center"><h3 className="text-sm font-bold text-gray-800 dark:text-white">Monthly Performance vs Target</h3></div>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-gray-50 dark:bg-gray-700 text-xs text-gray-500 dark:text-gray-300 uppercase font-medium"><tr><th className="px-6 py-3 text-left">Month</th><th className="px-6 py-3 text-right">Baseline (Prev Year)</th><th className="px-6 py-3 text-right text-green-700 dark:text-green-400">Target Goal</th><th className="px-6 py-3 text-right">Actual</th><th className="px-6 py-3 text-right">Variance</th></tr></thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {projectionTable.map((row, i) => (
                                <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
                                    <td className="px-6 py-3 font-medium text-gray-900 dark:text-gray-200">{row.name}</td>
                                    <td className="px-6 py-3 text-right text-gray-500 dark:text-gray-400">{formatCurrency(row.baseline)}</td>
                                    <td className="px-6 py-3 text-right text-green-700 dark:text-green-400 font-medium">{formatCurrency(row.target)}</td>
                                    <td className={`px-6 py-3 text-right font-bold ${row.actual === null ? 'text-gray-300 dark:text-gray-600' : 'text-gray-900 dark:text-white'}`}>{row.actual === null ? '-' : formatCurrency(row.actual)}</td>
                                    <td className="px-6 py-3 text-right font-medium">{row.actual === null ? '-' : <span className={row.actual - row.target >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>{row.actual - row.target >= 0 ? '+' : ''}{formatCurrency(row.actual - row.target)}</span>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default OverviewStatsCards;