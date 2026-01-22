import React, { useState, useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, AreaChart, Area, CartesianGrid, XAxis, YAxis, BarChart, Bar } from 'recharts';
import * as Icons from './Icons';
import { formatCurrency, formatPercent, formatDate, getRegion } from '../utils';
import { COLORS, MONTHS } from '../constants';
import CustomerDetailView from './CustomerDetailView';

const CityAnalysis = ({ stats, notes, tags, contacts, onAddTag, onRemoveTag, onSaveContact, onToggleArchive, archivedCustomers, setEditingNoteCustomer, setTempNote, saveNote }) => {
    // --- STATE ---
    const [viewByRegion, setViewByRegion] = useState(false);
    const [selectedRegion, setSelectedRegion] = useState(null);
    const [selectedCity, setSelectedCity] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [viewOthers, setViewOthers] = useState(false);
    const [cityDrillSearchTerm, setCityDrillSearchTerm] = useState('');
    const [cityChartMode, setCityChartMode] = useState('history'); 
    const [pieChartMode, setPieChartMode] = useState('all'); 
    const [sortConfig, setSortConfig] = useState({ key: 'totalRevenue', direction: 'desc' });
    
    // Pagination State
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = 10;

    // --- HELPER: EXPORT DATA ---
    const handleExportHistory = () => {
        if (!stats) return;

        // 1. Generate Timeline Headers (All unique Year-Months sorted)
        // We use trendChartData as the master timeline to ensure correct ordering
        const timelineCols = stats.trendChartData.map(d => ({
            key: `${d.year}-${d.month}`,
            label: `${MONTHS[d.month].slice(0,3)} '${d.year.toString().slice(2)}`
        }));

        // 2. Build Rows (Group by City)
        // We iterate through all known cities in the invoices
        const cityMap = {};
        stats.allInvoices.forEach(inv => {
            if (!cityMap[inv.city]) {
                cityMap[inv.city] = {
                    Region: getRegion(inv.city),
                    City: inv.city,
                    data: {} 
                };
            }
            const timeKey = `${inv.year}-${inv.month}`;
            cityMap[inv.city].data[timeKey] = (cityMap[inv.city].data[timeKey] || 0) + inv.subtotal;
        });

        // 3. Construct CSV
        let csvContent = "data:text/csv;charset=utf-8,";
        
        // Header Row
        csvContent += "Region,City," + timelineCols.map(c => c.label).join(",") + "\n";

        // Data Rows
        Object.values(cityMap).sort((a,b) => a.Region.localeCompare(b.Region) || a.City.localeCompare(b.City)).forEach(row => {
            const timeValues = timelineCols.map(col => (row.data[col.key] || 0).toFixed(2));
            csvContent += `"${row.Region}","${row.City}",${timeValues.join(",")}\n`;
        });

        // 4. Download
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "Whitetooth_Regional_Sales_History.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    // --- SORTING & PAGINATION ---
    const requestSort = (key) => {
        let direction = 'desc';
        if (sortConfig.key === key && sortConfig.direction === 'desc') {
            direction = 'asc';
        }
        setSortConfig({ key, direction });
        setCurrentPage(1); 
    };

    const sortData = (data) => {
        return [...data].sort((a, b) => {
            let valA = a[sortConfig.key] || 0;
            let valB = b[sortConfig.key] || 0;
            if (typeof valA === 'string') {
                return sortConfig.direction === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
            }
            return sortConfig.direction === 'asc' ? valA - valB : valB - valA;
        });
    };

    // --- REGION CHART DATA (NEW) ---
    const regionChartData = useMemo(() => {
        if (!selectedRegion || !stats) return null;

        // Aggregate all invoices for this region by month
        const regionInvoices = stats.allInvoices.filter(inv => getRegion(inv.city) === selectedRegion);
        
        // Use global trend data structure to ensure we have all months (even empty ones)
        return stats.trendChartData.map(period => {
            const total = regionInvoices
                .filter(inv => inv.year === period.year && inv.month === period.month)
                .reduce((sum, inv) => sum + inv.subtotal, 0);
            return { 
                name: `${period.monthName.slice(0,3)} '${period.year.toString().slice(2)}`, 
                total,
                year: period.year 
            };
        });
    }, [selectedRegion, stats]);

    // --- CITY DASHBOARD LOGIC (Middle State) ---
    const cityDashboardData = useMemo(() => {
        if (!selectedCity || !stats) return null;

        const cityInvoices = stats.allInvoices.filter(i => i.city === selectedCity);
        const cityCusts = stats.topCustomers.filter(c => c.city === selectedCity && !archivedCustomers.has(c.name));
        
        const historyData = stats.trendChartData.map(period => {
            const total = cityInvoices
                .filter(inv => inv.year === period.year && inv.month === period.month)
                .reduce((sum, inv) => sum + inv.subtotal, 0);
            return { name: `${period.monthName.slice(0,3)} '${period.year.toString().slice(2)}`, total };
        });

        const seasonalityMap = Array.from({ length: 12 }, () => ({ sum: 0 }));
        cityInvoices.forEach(inv => seasonalityMap[inv.month].sum += inv.subtotal);
        const uniqueYears = new Set(cityInvoices.map(i => i.year)).size || 1;
        const seasonalityData = MONTHS.map((m, i) => ({ name: m, total: seasonalityMap[i].sum / uniqueYears }));

        const day = 24 * 60 * 60 * 1000;
        const activeCount = cityCusts.filter(c => (stats.maxDate - c.lastOrderDate) < (90 * day)).length;
        const healthScore = cityCusts.length > 0 ? (activeCount / cityCusts.length) * 100 : 0;

        const cityItems = stats.allItems.filter(i => i.city === selectedCity);
        const productBuyers = {}; 
        cityItems.forEach(i => { 
            if (!productBuyers[i.style]) productBuyers[i.style] = new Set(); 
            productBuyers[i.style].add(i.customer); 
        });
        
        const opportunities = stats.topStyles.slice(0, 5).map(s => { 
            const buyers = productBuyers[s.name] ? productBuyers[s.name].size : 0; 
            const penetration = cityCusts.length > 0 ? (buyers / cityCusts.length) : 0; 
            return { name: s.name, penetration, missing: cityCusts.length - buyers }; 
        }).filter(o => o.penetration < 0.60).sort((a,b) => a.penetration - b.penetration);

        let customerList = cityCusts;
        if (cityDrillSearchTerm) {
            customerList = customerList.filter(c => c.name.toLowerCase().includes(cityDrillSearchTerm.toLowerCase()));
        }
        
        return {
            activeChartData: cityChartMode === 'history' ? historyData : seasonalityData,
            activeCount,
            totalCount: cityCusts.length,
            healthScore,
            topOpportunity: opportunities.length > 0 ? opportunities[0] : null,
            customerList: sortData(customerList)
        };
    }, [selectedCity, stats, cityChartMode, cityDrillSearchTerm, archivedCustomers, sortConfig]);

    // --- PIE CHART DATA ---
    const pieData = useMemo(() => {
        let raw = [];
        const targetYear = pieChartMode === 'all' ? 'all' : parseInt(pieChartMode);
        const filterFn = (i) => targetYear === 'all' ? true : i.year === targetYear;

        if (selectedCustomer) {
            const items = stats.allItems.filter(i => i.customer === selectedCustomer && filterFn(i));
            const map = {};
            items.forEach(i => map[i.style] = (map[i.style] || 0) + i.litres);
            raw = Object.entries(map).map(([k,v]) => ({ name: k, value: v }));
        } else {
            // FIX: If in Region Mode but NO region selected, show Regions.
            if (viewByRegion && !selectedRegion) {
                const map = {};
                stats.allInvoices.filter(filterFn).forEach(i => {
                    const r = getRegion(i.city);
                    map[r] = (map[r] || 0) + i.subtotal;
                });
                raw = Object.entries(map).map(([k,v]) => ({ name: k, value: v }));
            } else {
                // Otherwise (City Mode OR Region Selected), show Cities.
                const map = {};
                stats.allInvoices.filter(filterFn).forEach(i => {
                    // Filter by region if one is selected
                    if (!selectedRegion || getRegion(i.city) === selectedRegion) {
                        map[i.city] = (map[i.city] || 0) + i.subtotal;
                    }
                });
                raw = Object.entries(map).map(([k,v]) => ({ name: k, value: v }));
            }
        }

        raw = raw.filter(d => d.value > 0).sort((a,b) => b.value - a.value);
        if (viewOthers) return raw.slice(10);
        if (raw.length <= 10) return raw;
        return [...raw.slice(0, 10), { name: 'Others', value: raw.slice(10).reduce((s,i) => s + i.value, 0) }];
    }, [stats, selectedCustomer, selectedCity, selectedRegion, viewByRegion, viewOthers, pieChartMode]);

    // --- RENDER 1: CUSTOMER DETAIL ---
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

    // --- RENDER 2: CITY DASHBOARD ---
    if (selectedCity && cityDashboardData) {
        return (
            <div className="space-y-6">
                <div className="flex justify-between items-center bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                    <div>
                        <button onClick={()=>setSelectedCity(null)} className="flex items-center text-sm text-blue-600 dark:text-blue-400 font-bold mb-1 hover:text-blue-800 dark:hover:text-blue-300 transition-colors">
                            <Icons.ArrowLeft className="w-4 h-4 mr-1"/> Back to {selectedRegion || 'Cities'}
                        </button>
                        <h3 className="text-2xl font-bold text-gray-800 dark:text-white flex items-center">
                            <Icons.MapPin className="w-6 h-6 mr-2 text-blue-500"/> {selectedCity}
                        </h3>
                    </div>
                    <div className="relative">
                        <Icons.Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400"/>
                        <input 
                            type="text" 
                            placeholder="Filter customers..." 
                            className="pl-9 pr-4 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm shadow-sm focus:ring-2 focus:ring-blue-500 outline-none bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400" 
                            value={cityDrillSearchTerm} 
                            onChange={e=>setCityDrillSearchTerm(e.target.value)}
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                        <div className="flex justify-between items-center mb-4">
                            <h4 className="text-sm font-bold text-gray-500 dark:text-gray-400 uppercase">Revenue Trends</h4>
                            <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                                <button onClick={() => setCityChartMode('history')} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${cityChartMode === 'history' ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>History</button>
                                <button onClick={() => setCityChartMode('seasonality')} className={`px-3 py-1 text-xs font-bold rounded-md transition-all ${cityChartMode === 'seasonality' ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`}>Seasonality</button>
                            </div>
                        </div>
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={cityDashboardData.activeChartData}>
                                    <defs>
                                        <linearGradient id="colorTotal" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" strokeOpacity={0.5} />
                                    <XAxis dataKey="name" tick={{fontSize:10, fill: '#6b7280'}} minTickGap={30} axisLine={false} tickLine={false} />
                                    <YAxis tickFormatter={(val) => `$${val/1000}k`} tick={{fontSize:10, fill: '#6b7280'}} axisLine={false} tickLine={false} />
                                    <Tooltip 
                                        contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}} 
                                        formatter={(v) => formatCurrency(v)} 
                                    />
                                    <Area type="monotone" dataKey="total" stroke="#3b82f6" fill="url(#colorTotal)" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                    
                    <div className="space-y-4">
                        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700">
                            <div className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-4">Account Health</div>
                            <div className="flex items-end justify-between mb-2">
                                <div className="text-3xl font-bold text-gray-800 dark:text-white">{cityDashboardData.activeCount} <span className="text-sm text-gray-400 font-normal">/ {cityDashboardData.totalCount}</span></div>
                                <div className={`text-sm font-bold px-2 py-1 rounded ${cityDashboardData.healthScore > 70 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'}`}>{Math.round(cityDashboardData.healthScore)}% Health</div>
                            </div>
                            <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2 overflow-hidden"><div className={`h-full rounded-full ${cityDashboardData.healthScore > 70 ? 'bg-green-500' : 'bg-amber-500'}`} style={{ width: `${cityDashboardData.healthScore}%` }}></div></div>
                        </div>
                        <div className="bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-200 dark:border-gray-700 border-l-4 border-l-amber-400 dark:border-l-amber-500">
                            <div className="text-xs font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wide mb-2 flex items-center"><Icons.TrendingUp className="w-3 h-3 mr-1"/> Pitch Opportunity</div>
                            {cityDashboardData.topOpportunity ? (
                                <div>
                                    <div className="text-lg font-bold text-gray-800 dark:text-white">{cityDashboardData.topOpportunity.name}</div>
                                    <div className="text-sm text-gray-500 dark:text-gray-400 mb-2">Only <span className="font-bold text-gray-900 dark:text-white">{formatPercent(cityDashboardData.topOpportunity.penetration)}</span> of {selectedCity} buys this.</div>
                                </div>
                            ) : <div className="text-sm text-gray-500 italic">High penetration on all top styles.</div>}
                        </div>
                    </div>
                </div>

                <div className="overflow-hidden rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm bg-white dark:bg-gray-800">
                    <table className="min-w-full divide-y divide-gray-200 dark:divide-gray-700">
                        <thead className="bg-gray-50 dark:bg-gray-700/50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase cursor-pointer" onClick={()=>requestSort('name')}>Customer</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-gray-500 dark:text-gray-400 uppercase cursor-pointer" onClick={()=>requestSort('lastOrderDate')}>Last Order</th>
                                <th className="px-6 py-3 text-right text-xs font-bold text-gray-500 dark:text-gray-400 uppercase cursor-pointer" onClick={()=>requestSort('totalRevenue')}>LTV</th>
                                <th className="px-6 py-3 text-right text-xs font-medium uppercase text-gray-500 dark:text-gray-400">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="bg-white dark:bg-gray-800 divide-y divide-gray-200 dark:divide-gray-700">
                            {cityDashboardData.customerList.map((cust, idx) => (
                                <tr key={idx} onClick={()=>setSelectedCustomer(cust.name)} className="hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer group transition-colors">
                                    <td className="px-6 py-4"><div className="text-sm font-bold text-gray-900 dark:text-white">{cust.name}</div></td>
                                    <td className="px-6 py-4 text-sm text-gray-500 dark:text-gray-400">{formatDate(cust.lastOrderDate)}</td>
                                    <td className="px-6 py-4 text-sm text-right font-medium text-gray-700 dark:text-gray-300">{formatCurrency(cust.totalRevenue)}</td>
                                    <td className="px-6 py-4 text-right" onClick={(e)=>e.stopPropagation()}>
                                        <button onClick={() => onToggleArchive(cust.name)} className="text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"><Icons.Archive className="w-4 h-4"/></button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }

    // --- RENDER 3: MAIN LIST (SCORECARDS + CHART + TABLE) ---
    let listToRender = [];
    if (viewByRegion) {
        if (selectedRegion) {
            listToRender = stats.topCities.filter(c => getRegion(c.name) === selectedRegion);
        } else {
            listToRender = stats.topRegions;
        }
    } else {
        listToRender = stats.topCities;
    }

    const sortedList = sortData(listToRender);
    const totalPages = Math.ceil(sortedList.length / itemsPerPage);
    const paginatedList = sortedList.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const topPerformers = [...sortedList].sort((a,b) => b.totalRevenue - a.totalRevenue).slice(0, 3);

    return (
        <div className="space-y-6">
            
            {/* A. Top Controls */}
            <div className="flex flex-col md:flex-row justify-between items-center gap-4 bg-white dark:bg-gray-800 p-4 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm">
                <div className="flex items-center gap-2">
                    <div className="flex bg-gray-100 dark:bg-gray-700 p-1 rounded-lg">
                        <button className={`px-4 py-2 text-xs font-bold rounded-md transition-all ${!viewByRegion ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`} onClick={() => { setViewByRegion(false); setSelectedRegion(null); setSelectedCity(null); }}>By City</button>
                        <button className={`px-4 py-2 text-xs font-bold rounded-md transition-all ${viewByRegion ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-300'}`} onClick={() => { setViewByRegion(true); setSelectedCity(null); }}>By Region</button>
                    </div>
                    {/* EXPORT BUTTON */}
                    <button onClick={handleExportHistory} className="px-4 py-2 text-xs font-bold text-gray-600 dark:text-gray-300 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 rounded-lg flex items-center transition-colors">
                        <Icons.Download className="w-4 h-4 mr-2"/> Export History
                    </button>
                </div>
                {selectedRegion && (
                    <button onClick={() => setSelectedRegion(null)} className="text-xs font-bold text-red-500 bg-red-50 dark:bg-red-900/30 px-3 py-1.5 rounded-lg border border-red-100 dark:border-red-900/50 hover:bg-red-100 dark:hover:bg-red-900/50">
                        Clear Region Filter ({selectedRegion})
                    </button>
                )}
            </div>

            {/* B. Top 3 Scorecards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {topPerformers.map((item, i) => (
                    <div 
                        key={i} 
                        onClick={() => {
                            if (viewByRegion && !selectedRegion) setSelectedRegion(item.name);
                            else setSelectedCity(item.name);
                        }}
                        className={`p-5 rounded-xl border cursor-pointer transition-all hover:shadow-lg hover:-translate-y-1 bg-white dark:bg-gray-800 ${i === 0 ? 'border-yellow-300 ring-1 ring-yellow-100 dark:border-yellow-600 dark:ring-yellow-900/30' : 'border-gray-100 dark:border-gray-700'}`}
                    >
                        <div className="flex justify-between items-start mb-2">
                            <div className="text-xs font-bold text-gray-400 uppercase">#{i+1} Performer</div>
                            {i === 0 && <Icons.Crown className="w-4 h-4 text-yellow-500"/>}
                        </div>
                        <div className="text-lg font-bold text-gray-800 dark:text-white truncate">{item.name}</div>
                        <div className="text-2xl font-extrabold text-blue-600 dark:text-blue-400 mt-1">{formatCurrency(item.totalRevenue)}</div>
                        <div className="text-xs text-gray-400 mt-2 flex justify-between">
                            <span>{item.region || selectedRegion || 'Region'}</span>
                            <span className="text-green-600 dark:text-green-400 font-bold">Top Market</span>
                        </div>
                    </div>
                ))}
            </div>

            {/* NEW: REGION DRILLDOWN CHART (Only when a region is selected) */}
            {selectedRegion && regionChartData && (
                <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700">
                    <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase mb-4">{selectedRegion} Sales History</h4>
                    <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={regionChartData}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" strokeOpacity={0.5} />
                                <XAxis dataKey="name" tick={{fontSize:10, fill: '#6b7280'}} minTickGap={30} axisLine={false} tickLine={false} />
                                <YAxis tickFormatter={(val) => `$${val/1000}k`} tick={{fontSize:10, fill: '#6b7280'}} axisLine={false} tickLine={false} />
                                <Tooltip 
                                    contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px'}} 
                                    formatter={(v) => formatCurrency(v)} 
                                />
                                <Bar dataKey="total" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* C. Interactive Pie Chart */}
                <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col">
                    <div className="flex justify-between items-center mb-4">
                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase">Revenue Distribution</h4>
                        <select 
                            className="text-xs border rounded p-1 bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-200 outline-none" 
                            value={pieChartMode} 
                            onChange={e => setPieChartMode(e.target.value)}
                        >
                            <option value="all">All Time</option>
                            {stats.years.map(y => <option key={y} value={y}>{y}</option>)}
                        </select>
                    </div>
                    <div className="flex-1 min-h-[350px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                                <Pie 
                                    data={pieData} dataKey="value" nameKey="name" 
                                    cx="50%" cy="50%" 
                                    innerRadius={90} outerRadius={130} 
                                    onClick={(d) => {
                                        if (d.name === 'Others') setViewOthers(true);
                                        else if (viewByRegion && !selectedRegion) setSelectedRegion(d.name);
                                        else setSelectedCity(d.name);
                                    }}
                                    className="cursor-pointer outline-none"
                                    stroke="none"
                                >
                                    {pieData.map((e, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                </Pie>
                                <Tooltip 
                                    contentStyle={{backgroundColor: '#1f2937', borderColor: '#374151', color: '#fff', borderRadius: '8px', fontSize: '12px'}}
                                    itemStyle={{color: '#fff'}}
                                    formatter={(value, name) => {
                                        const total = pieData.reduce((a, b) => a + b.value, 0);
                                        const pct = total > 0 ? value / total : 0;
                                        return [`${formatCurrency(value)} (${formatPercent(pct)})`, name];
                                    }}
                                />
                                <Legend wrapperStyle={{fontSize: '12px', paddingTop: '10px'}} />
                            </PieChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                {/* D. Data Table (Dynamic Context) */}
                <div className="lg:col-span-2 bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col overflow-hidden">
                    <div className="px-6 py-4 border-b border-gray-50 dark:border-gray-700 bg-gray-50/50 dark:bg-gray-700/30 flex justify-between items-center">
                        <h4 className="text-sm font-bold text-gray-800 dark:text-white">
                            {viewByRegion ? (selectedRegion ? `Cities in ${selectedRegion}` : "All Regions") : "Cities List"}
                        </h4>
                        <span className="text-xs text-gray-400 font-bold">{sortedList.length} Total</span>
                    </div>
                    
                    <div className="flex-1 overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className="bg-white dark:bg-gray-800 text-gray-500 dark:text-gray-400 border-b border-gray-100 dark:border-gray-700">
                                <tr>
                                    <th className="px-6 py-3 text-left font-bold cursor-pointer hover:text-blue-600 dark:hover:text-blue-400" onClick={() => requestSort('name')}>Name</th>
                                    {stats.years.slice(-2).map(y => (
                                        <th key={y} className="px-6 py-3 text-right font-bold cursor-pointer hover:text-blue-600 dark:hover:text-blue-400" onClick={() => requestSort(`revenue_${y}`)}>{y}</th>
                                    ))}
                                    <th className="px-6 py-3 text-right font-bold cursor-pointer hover:text-blue-600 dark:hover:text-blue-400" onClick={() => requestSort('totalRevenue')}>Total</th>
                                    <th className="px-4 py-3"></th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
                                {paginatedList.map((item, i) => (
                                    <tr 
                                        key={i} 
                                        onClick={() => {
                                            if (viewByRegion && !selectedRegion) setSelectedRegion(item.name); 
                                            else setSelectedCity(item.name); 
                                        }}
                                        className="hover:bg-blue-50 dark:hover:bg-blue-900/20 cursor-pointer transition-colors group bg-white dark:bg-gray-800"
                                    >
                                        <td className="px-6 py-3 font-bold text-gray-800 dark:text-gray-200 group-hover:text-blue-700 dark:group-hover:text-blue-400">{item.name}</td>
                                        {stats.years.slice(-2).map(y => (
                                            <td key={y} className="px-6 py-3 text-right text-gray-500 dark:text-gray-400">{formatCurrency(item[`revenue_${y}`] || 0)}</td>
                                        ))}
                                        <td className="px-6 py-3 text-right font-bold text-gray-900 dark:text-white">{formatCurrency(item.totalRevenue)}</td>
                                        <td className="px-4 py-3 text-right text-gray-300 dark:text-gray-600 group-hover:text-blue-500 dark:group-hover:text-blue-400"><Icons.ChevronRight className="w-4 h-4 inline"/></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>

                    {/* Pagination */}
                    <div className="p-4 border-t border-gray-100 dark:border-gray-700 flex justify-between items-center bg-gray-50 dark:bg-gray-700/30">
                        <button 
                            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                            disabled={currentPage === 1}
                            className="px-3 py-1 text-xs font-bold rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Previous
                        </button>
                        <span className="text-xs font-bold text-gray-500 dark:text-gray-400">Page {currentPage} of {totalPages}</span>
                        <button 
                            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                            disabled={currentPage === totalPages}
                            className="px-3 py-1 text-xs font-bold rounded bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default CityAnalysis;