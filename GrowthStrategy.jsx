import React, { useState, useMemo } from 'react';
import { AreaChart, Area, BarChart, Bar, CartesianGrid, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, Cell, ComposedChart, Line } from 'recharts';
import * as Icons from './Icons';
import { formatCurrency, formatPercent, getRegion } from '../utils';
import { MONTHS, COLORS } from '../constants';
import CustomerDetailView from './CustomerDetailView';

// --- CUSTOM TOOLTIP COMPONENT ---
const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        // The data object for this specific month is attached to the first payload item
        const data = payload[0].payload; 
        
        return (
            <div className="bg-gray-900/95 border border-gray-700 p-3 rounded-xl shadow-xl text-xs text-white backdrop-blur-sm z-50">
                <p className="font-bold mb-2 text-gray-300 border-b border-gray-700 pb-1">{label}</p>
                {payload.map((entry, index) => (
                    <div key={index} className="flex items-center justify-between gap-6 mb-1">
                        <span className="flex items-center">
                            {/* Use color from payload or hardcode based on dataKey to ensure matching lines */}
                            <span className="w-2 h-2 rounded-full mr-2" style={{ backgroundColor: entry.color }}></span>
                            <span style={{ color: '#d1d5db' }}>{entry.name}:</span>
                        </span>
                        <span className="font-mono font-bold">{formatCurrency(entry.value)}</span>
                    </div>
                ))}
                {/* TOTAL SALES SUMMARY */}
                <div className="border-t border-gray-600 mt-2 pt-2 flex items-center justify-between gap-6">
                    <span className="text-white font-bold uppercase tracking-wider text-[10px]">Total Sales:</span>
                    <span className="font-mono font-bold text-white text-sm">{formatCurrency(data.total)}</span>
                </div>
            </div>
        );
    }
    return null;
};

const GrowthStrategy = ({ stats, notes, tags, contacts, onAddTag, onRemoveTag, onSaveContact, onToggleArchive, archivedCustomers, setEditingNoteCustomer, setTempNote, saveNote }) => {
    // --- STATE ---
    const [selectedYear, setSelectedYear] = useState(stats.years[stats.years.length - 1]);
    const [regionFilter, setRegionFilter] = useState('All');
    const [cityFilter, setCityFilter] = useState('All');
    const [activeCategory, setActiveCategory] = useState(null); // 'new', 'growth', 'declining', 'lost'
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    
    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // --- YEAR NAVIGATION HELPERS ---
    const sortedYears = useMemo(() => [...stats.years].sort((a,b) => a - b), [stats.years]);
    const currentYearIndex = sortedYears.indexOf(selectedYear);

    const handlePrevYear = () => {
        if (currentYearIndex > 0) {
            setSelectedYear(sortedYears[currentYearIndex - 1]);
            setActiveCategory(null);
        }
    };

    const handleNextYear = () => {
        if (currentYearIndex < sortedYears.length - 1) {
            setSelectedYear(sortedYears[currentYearIndex + 1]);
            setActiveCategory(null);
        }
    };

    // --- 1. CORE ANALYSIS LOGIC (YTD AWARE) ---
    const analysis = useMemo(() => {
        if (!stats) return null;
        
        const year = selectedYear;
        // Logic to find previous year in dataset (or just year - 1)
        const prevYear = year - 1; 
        const hasPrevYearData = stats.years.includes(prevYear);
        
        if (!hasPrevYearData) return { isValid: false, year };

        // 1. Determine YTD Cutoff
        const maxDateVal = Math.max(...stats.allInvoices.map(i => i.date));
        const maxDate = new Date(maxDateVal);
        const isYTDMode = year === maxDate.getFullYear();
        
        const isWithinYTD = (timestamp) => {
            if (!isYTDMode) return true;
            const d = new Date(timestamp);
            if (d.getMonth() < maxDate.getMonth()) return true;
            if (d.getMonth() === maxDate.getMonth() && d.getDate() <= maxDate.getDate()) return true;
            return false;
        };

        const groups = { new: [], growth: [], declining: [], lost: [] };
        const totals = { new: 0, growth: 0, declining: 0, lost: 0, netChange: 0, actualTotal: 0 };
        const categoryMap = new Map();

        // 2. Aggregate Customer Revenue
        const custRev = {};
        
        stats.allInvoices.forEach(inv => {
            if (regionFilter !== 'All' && getRegion(inv.city) !== regionFilter) return;
            if (cityFilter !== 'All' && inv.city !== cityFilter) return;

            const name = inv.customer;
            if (!custRev[name]) custRev[name] = { curr: 0, prev: 0, city: inv.city };

            if (inv.year === year) {
                custRev[name].curr += inv.subtotal;
            } else if (inv.year === prevYear) {
                if (isWithinYTD(inv.date)) {
                    custRev[name].prev += inv.subtotal;
                }
            }
        });

        // 3. Classify Customers
        Object.entries(custRev).forEach(([name, data]) => {
            const { curr, prev, city } = data;
            const diff = curr - prev;
            const row = { name, city, curr, prev, diff, pct: prev > 0 ? diff / prev : 1.0 };

            let cat = '';
            if (curr > 0) {
                totals.actualTotal += curr;
                if (prev === 0) {
                    cat = 'new';
                    totals.new += curr;
                } else if (curr >= prev) {
                    cat = 'growth';
                    totals.growth += diff;
                } else {
                    cat = 'declining';
                    totals.declining += diff;
                }
            } else if (prev > 0) {
                cat = 'lost';
                totals.lost -= prev; 
                row.curr = 0; 
                row.diff = -prev; 
                row.pct = -1.0;
            }

            if (cat) {
                groups[cat].push(row);
                categoryMap.set(name, cat);
            }
        });

        totals.netChange = totals.new + totals.growth + totals.declining + totals.lost;

        // 4. Build Monthly Data for Chart
        const monthlyData = MONTHS.map((m, i) => ({
            name: m, monthIndex: i, 
            new: 0, growth: 0, declining: 0, lost: 0, total: 0
        }));

        stats.allInvoices.forEach(inv => {
            if (regionFilter !== 'All' && getRegion(inv.city) !== regionFilter) return;
            if (cityFilter !== 'All' && inv.city !== cityFilter) return;

            const cat = categoryMap.get(inv.customer);
            if (!cat) return;

            if (inv.year === year) {
                if (cat === 'new') monthlyData[inv.month].new += inv.subtotal;
                else if (cat === 'growth') monthlyData[inv.month].growth += inv.subtotal;
                else if (cat === 'declining') monthlyData[inv.month].declining += inv.subtotal;
                
                // Track Total Sales for Tooltip
                monthlyData[inv.month].total += inv.subtotal;
            }
            
            if (inv.year === prevYear && cat === 'lost') {
                if (isWithinYTD(inv.date)) {
                    monthlyData[inv.month].lost += inv.subtotal;
                }
            }
        });

        groups.new.sort((a,b) => b.curr - a.curr);
        groups.growth.sort((a,b) => b.diff - a.diff);
        groups.declining.sort((a,b) => a.diff - b.diff);
        groups.lost.sort((a,b) => a.diff - b.diff);

        return { isValid: true, year, prevYear, groups, totals, monthlyData, isYTDMode };
    }, [stats, selectedYear, regionFilter, cityFilter]);

    // --- RENDER: CUSTOMER DETAIL ---
    if (selectedCustomer) {
        return (
            <CustomerDetailView 
                customerName={selectedCustomer} 
                stats={stats} 
                notes={notes} 
                tags={tags} 
                contacts={contacts} 
                onAddTag={onAddTag} 
                onRemoveTag={onRemoveTag} 
                onBack={() => setSelectedCustomer(null)} 
                onEditNote={(e, name) => { e.stopPropagation(); setEditingNoteCustomer(name); setTempNote(notes[name] || ''); }}
                onSaveContact={onSaveContact}
                onToggleArchive={onToggleArchive}
                isArchived={archivedCustomers.has(selectedCustomer)}
            />
        );
    }

    if (!analysis || !analysis.isValid) {
        return (
            <div className="p-10 text-center bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 flex flex-col items-center justify-center h-[500px]">
                <div className="text-gray-400 dark:text-gray-500 mb-4 text-lg">No historical data available for comparison.</div>
                <div className="flex items-center bg-gray-50 dark:bg-gray-700 rounded-lg p-1 border border-gray-200 dark:border-gray-600">
                    <button 
                        onClick={handlePrevYear} 
                        disabled={currentYearIndex <= 0}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded disabled:opacity-30 transition-colors text-gray-600 dark:text-gray-300"
                    >
                        <Icons.ChevronLeft className="w-5 h-5" />
                    </button>
                    <span className="px-4 text-sm font-bold text-gray-700 dark:text-gray-200 min-w-[60px] text-center">{selectedYear}</span>
                    <button 
                        onClick={handleNextYear} 
                        disabled={currentYearIndex >= sortedYears.length - 1}
                        className="p-2 hover:bg-gray-200 dark:hover:bg-gray-600 rounded disabled:opacity-30 transition-colors text-gray-600 dark:text-gray-300"
                    >
                        <Icons.ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            </div>
        );
    }

    // --- PREPARE PAGINATED LIST ---
    const activeList = activeCategory 
        ? analysis.groups[activeCategory] 
        : [...analysis.groups.new, ...analysis.groups.growth, ...analysis.groups.declining, ...analysis.groups.lost];
        
    const filteredList = activeList.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()));
    const totalPages = Math.ceil(filteredList.length / itemsPerPage);
    const paginatedList = filteredList.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const handleSearch = (e) => {
        setSearchTerm(e.target.value);
        setCurrentPage(1); 
    };

    return (
        <div className="space-y-6">
            
            {/* 1. TOP CONTROLS */}
            <div className="flex flex-col md:flex-row justify-between items-center bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                <div>
                    <h3 className="text-lg font-bold text-gray-800 dark:text-white flex items-center">
                        <Icons.GitCompare className="w-5 h-5 mr-2 text-blue-600 dark:text-blue-400"/> 
                        Growth Analysis 
                        <span className="ml-2 text-sm text-gray-400 font-normal">
                            ({analysis.prevYear} vs {analysis.year}) 
                            {analysis.isYTDMode && <span className="text-amber-500 font-bold ml-2 text-xs border border-amber-200 bg-amber-50 px-2 py-0.5 rounded">YTD Comparison</span>}
                        </span>
                    </h3>
                </div>
                <div className="flex gap-2">
                    {/* Region Filter */}
                    <select 
                        className="p-2 border border-gray-200 dark:border-gray-600 rounded-lg text-xs font-bold text-gray-700 dark:text-gray-200 bg-gray-50 dark:bg-gray-700 outline-none"
                        value={regionFilter}
                        onChange={(e) => { setRegionFilter(e.target.value); setCityFilter('All'); }}
                    >
                        <option value="All">All Regions</option>
                        <option value="Kootenays">Kootenays</option>
                        <option value="West & Okanagan">West & Okanagan</option>
                        <option value="Alberta/Other">Alberta/Other</option>
                    </select>

                    {/* Year Navigation Arrows */}
                    <div className="flex items-center bg-gray-50 dark:bg-gray-700 rounded-lg p-1 border border-gray-200 dark:border-gray-600">
                        <button 
                            onClick={handlePrevYear} 
                            disabled={currentYearIndex <= 0}
                            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-gray-600 dark:text-gray-300"
                        >
                            <Icons.ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="px-3 text-xs font-bold text-gray-700 dark:text-gray-200 min-w-[50px] text-center select-none">
                            {selectedYear}
                        </span>
                        <button 
                            onClick={handleNextYear} 
                            disabled={currentYearIndex >= sortedYears.length - 1}
                            className="p-1 hover:bg-gray-200 dark:hover:bg-gray-600 rounded disabled:opacity-30 disabled:cursor-not-allowed transition-colors text-gray-600 dark:text-gray-300"
                        >
                            <Icons.ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>

            {/* 2. SCORECARDS */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div 
                    onClick={() => { setActiveCategory(activeCategory === 'new' ? null : 'new'); setCurrentPage(1); }}
                    className={`p-5 rounded-xl border-2 cursor-pointer transition-all hover:-translate-y-1 hover:shadow-md ${activeCategory === 'new' ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/30 dark:border-blue-400' : 'border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800'}`}
                >
                    <div className="text-xs font-bold text-blue-600 dark:text-blue-400 uppercase mb-1">New Business</div>
                    <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatCurrency(analysis.totals.new)}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{analysis.groups.new.length} accounts acquired</div>
                </div>

                <div 
                    onClick={() => { setActiveCategory(activeCategory === 'growth' ? null : 'growth'); setCurrentPage(1); }}
                    className={`p-5 rounded-xl border-2 cursor-pointer transition-all hover:-translate-y-1 hover:shadow-md ${activeCategory === 'growth' ? 'border-green-500 bg-green-50 dark:bg-green-900/30 dark:border-green-400' : 'border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800'}`}
                >
                    <div className="text-xs font-bold text-green-600 dark:text-green-400 uppercase mb-1">Organic Growth</div>
                    <div className="text-2xl font-extrabold text-gray-900 dark:text-white">+{formatCurrency(analysis.totals.growth)}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{analysis.groups.growth.length} accounts grew</div>
                </div>

                <div 
                    onClick={() => { setActiveCategory(activeCategory === 'declining' ? null : 'declining'); setCurrentPage(1); }}
                    className={`p-5 rounded-xl border-2 cursor-pointer transition-all hover:-translate-y-1 hover:shadow-md ${activeCategory === 'declining' ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/30 dark:border-amber-400' : 'border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800'}`}
                >
                    <div className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase mb-1">Contraction</div>
                    <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatCurrency(analysis.totals.declining)}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{analysis.groups.declining.length} accounts dropped</div>
                </div>

                <div 
                    onClick={() => { setActiveCategory(activeCategory === 'lost' ? null : 'lost'); setCurrentPage(1); }}
                    className={`p-5 rounded-xl border-2 cursor-pointer transition-all hover:-translate-y-1 hover:shadow-md ${activeCategory === 'lost' ? 'border-red-500 bg-red-50 dark:bg-red-900/30 dark:border-red-400' : 'border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800'}`}
                >
                    <div className="text-xs font-bold text-red-600 dark:text-red-400 uppercase mb-1">Churn Loss</div>
                    <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatCurrency(analysis.totals.lost)}</div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{analysis.groups.lost.length} accounts lost</div>
                </div>
            </div>

            {/* 3. CHARTS & TABLES SPLIT */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* LEFT: Stacked Area Chart (Revenue Composition) */}
                <div className="lg:col-span-2 bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                    <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-6 flex items-center">
                        <Icons.TrendingUp className="w-4 h-4 mr-2 text-blue-500"/> Revenue Composition
                    </h4>
                    <div className="h-72">
                        <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart data={analysis.monthlyData} margin={{top: 10, right: 10, left: 0, bottom: 0}}>
                                <defs>
                                    <linearGradient id="colorNew" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.1}/>
                                    </linearGradient>
                                    <linearGradient id="colorGrowth" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0.1}/>
                                    </linearGradient>
                                    <linearGradient id="colorDec" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8}/>
                                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.1}/>
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" strokeOpacity={0.2} />
                                <XAxis dataKey="name" tick={{fontSize:10, fill:'#9ca3af'}} axisLine={false} tickLine={false} />
                                <YAxis tickFormatter={(v) => `$${v/1000}k`} width={40} tick={{fontSize:10, fill:'#9ca3af'}} axisLine={false} tickLine={false} />
                                <Tooltip content={<CustomTooltip />} />
                                <Legend wrapperStyle={{fontSize:'12px'}} iconType="circle"/>
                                
                                <Area type="monotone" dataKey="new" stackId="1" stroke="#3b82f6" fill="url(#colorNew)" name="New Business" />
                                <Area type="monotone" dataKey="growth" stackId="1" stroke="#10b981" fill="url(#colorGrowth)" name="Organic Growth" />
                                <Area type="monotone" dataKey="declining" stackId="1" stroke="#f59e0b" fill="url(#colorDec)" name="Retained/Contracted" />
                                
                                <Line type="monotone" dataKey="lost" stroke="#ef4444" strokeWidth={3} dot={false} strokeDasharray="5 5" name="Churn (Lost Rev)" />
                            </ComposedChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* RIGHT: Net Change Bridge */}
                <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col">
                    <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-6">Net Performance Bridge {analysis.isYTDMode ? "(YTD)" : ""}</h4>
                    <div className="flex-1 min-h-[250px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart 
                                data={[
                                    { name: 'New', value: analysis.totals.new, color: '#3b82f6' },
                                    { name: 'Growth', value: analysis.totals.growth, color: '#16a34a' },
                                    { name: 'Decline', value: Math.abs(analysis.totals.declining), color: '#f59e0b' },
                                    { name: 'Lost', value: Math.abs(analysis.totals.lost), color: '#ef4444' },
                                    { name: 'Net', value: analysis.totals.netChange, color: analysis.totals.netChange >= 0 ? '#10b981' : '#dc2626' }
                                ]}
                                layout="vertical"
                            >
                                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#374151" strokeOpacity={0.2} />
                                <XAxis type="number" hide />
                                <YAxis dataKey="name" type="category" width={60} tick={{fontSize:11, fontWeight:'bold', fill:'#9ca3af'}} />
                                <Tooltip cursor={{fill: 'rgba(255,255,255,0.1)'}} 
                                    contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px', fontSize:'12px'}}
                                    formatter={(v) => formatCurrency(v)} 
                                />
                                <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={30}>
                                    {
                                        [0,1,2,3,4].map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={[
                                                '#3b82f6', '#16a34a', '#f59e0b', '#ef4444', 
                                                analysis.totals.netChange >= 0 ? '#10b981' : '#dc2626'
                                            ][index]} />
                                        ))
                                    }
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* 4. DETAILED TABLE (PAGINATED) */}
            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                <div className="p-4 border-b border-gray-50 dark:border-gray-700 flex justify-between items-center bg-gray-50/50 dark:bg-gray-700/30">
                    <div className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase">
                        {activeCategory ? `${activeCategory} Accounts` : 'All Accounts'} 
                        <span className="ml-2 text-gray-400 font-normal">({filteredList.length})</span>
                    </div>
                    <div className="relative">
                        <Icons.Search className="w-3 h-3 absolute left-2.5 top-2.5 text-gray-400"/>
                        <input 
                            type="text" 
                            placeholder="Search list..." 
                            className="pl-8 pr-3 py-1.5 border border-gray-200 dark:border-gray-600 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none bg-white dark:bg-gray-800 text-gray-900 dark:text-white"
                            value={searchTerm}
                            onChange={handleSearch}
                        />
                    </div>
                </div>
                
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700">
                            <tr>
                                <th className="px-6 py-3 text-left font-bold">Customer</th>
                                <th className="px-6 py-3 text-right font-bold text-gray-400">{analysis.prevYear} {analysis.isYTDMode ? "(YTD)" : ""}</th>
                                <th className="px-6 py-3 text-right font-bold">{analysis.year}</th>
                                <th className="px-6 py-3 text-right font-bold">Net Change</th>
                                <th className="px-6 py-3 text-right font-bold">% Change</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 dark:divide-gray-700 bg-white dark:bg-gray-800">
                            {paginatedList.map((c, i) => (
                                <tr key={i} onClick={() => setSelectedCustomer(c.name)} className="hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer transition-colors">
                                    <td className="px-6 py-3">
                                        <div className="font-bold text-gray-900 dark:text-white">{c.name}</div>
                                        <div className="text-xs text-gray-400">{c.city}</div>
                                    </td>
                                    <td className="px-6 py-3 text-right text-gray-400">{formatCurrency(c.prev)}</td>
                                    <td className="px-6 py-3 text-right font-medium text-gray-800 dark:text-gray-200">{formatCurrency(c.curr)}</td>
                                    <td className={`px-6 py-3 text-right font-bold ${c.diff >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                        {c.diff > 0 ? '+' : ''}{formatCurrency(c.diff)}
                                    </td>
                                    <td className="px-6 py-3 text-right text-xs">
                                        {c.pct === -1.0 ? <span className="bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400 px-2 py-1 rounded">LOST</span> : 
                                         c.prev === 0 ? <span className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 px-2 py-1 rounded">NEW</span> : 
                                         <span className={c.diff >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}>{formatPercent(c.pct)}</span>}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Pagination Footer */}
                <div className="p-4 border-t border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-700/30">
                    <button 
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="px-3 py-1 text-xs font-bold rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                    >
                        Previous
                    </button>
                    <span className="text-xs font-bold text-gray-500 dark:text-gray-400">Page {currentPage} of {totalPages}</span>
                    <button 
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages}
                        className="px-3 py-1 text-xs font-bold rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50"
                    >
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
};

export default GrowthStrategy;