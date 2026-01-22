import React, { useState, useMemo } from 'react';
import * as Icons from './Icons';
import { formatCurrency, formatPercent, getRegion } from '../utils';

const CustomerList = ({ 
    stats, tags, archivedCustomers, selectedCustomer, 
    onSelectCustomer, onOpenMerge, onUploadContacts 
}) => {
    // --- LOCAL STATE ---
    const [searchTerm, setSearchTerm] = useState('');
    const [regionFilter, setRegionFilter] = useState('All');
    const [cityFilter, setCityFilter] = useState('All');
    const [sortConfig, setSortConfig] = useState({ key: 'revenue_current', direction: 'desc' });
    const [viewMetric, setViewMetric] = useState('lifetime'); 

    // --- 1. CALCULATE LAST YEAR-TO-DATE (LYTD) MAP ---
    // This creates a dictionary { 'CustomerName': 5000 } representing what they bought
    // up to this exact date last year.
    const lytdMap = useMemo(() => {
        if (!stats || stats.years.length < 2) return {};

        const maxDate = new Date(stats.maxDate); // The latest date in your data
        const cutoffMonth = maxDate.getMonth();
        const cutoffDay = maxDate.getDate();
        const prevYear = stats.years[stats.years.length - 2];
        const map = {};

        // Iterate all invoices to sum up LYTD
        stats.allInvoices.forEach(inv => {
            if (inv.year === prevYear) {
                const d = new Date(inv.date);
                // Check if this invoice happened on/before the cutoff date in the previous year
                if (d.getMonth() < cutoffMonth || (d.getMonth() === cutoffMonth && d.getDate() <= cutoffDay)) {
                    map[inv.customer] = (map[inv.customer] || 0) + inv.subtotal;
                }
            }
        });
        return map;
    }, [stats]);

    // --- 2. FILTER & SORT LOGIC ---
    const filteredCustomers = useMemo(() => {
        if (!stats) return [];
        
        let data = stats.topCustomers.filter(c => !archivedCustomers.has(c.name));
        const curYear = stats.years[stats.years.length - 1];
        
        // Search
        if (searchTerm) {
            const term = searchTerm.toLowerCase();
            data = data.filter(c => c.name.toLowerCase().includes(term) || c.city.toLowerCase().includes(term));
        }

        // Geo Filter
        if (regionFilter !== 'All') {
            data = data.filter(c => getRegion(c.city) === regionFilter);
        }
        if (cityFilter !== 'All') {
            data = data.filter(c => c.city === cityFilter);
        }

        // Sorting
        const dir = sortConfig.direction === 'asc' ? 1 : -1;
        return data.sort((a, b) => {
            let valA, valB;
            switch (sortConfig.key) {
                case 'revenue_current':
                    valA = a[`revenue_${curYear}`] || 0;
                    valB = b[`revenue_${curYear}`] || 0;
                    break;
                case 'growth':
                    // Sort by Growth % vs LYTD
                    const curA = a[`revenue_${curYear}`] || 0;
                    const prevA = lytdMap[a.name] || 0;
                    valA = prevA > 0 ? (curA - prevA) / prevA : (curA > 0 ? 1 : 0);
                    
                    const curB = b[`revenue_${curYear}`] || 0;
                    const prevB = lytdMap[b.name] || 0;
                    valB = prevB > 0 ? (curB - prevB) / prevB : (curB > 0 ? 1 : 0);
                    break;
                case 'recency':
                    valA = a.lastOrderDate;
                    valB = b.lastOrderDate;
                    break;
                case 'frequency':
                    valA = a.avgInterval || 999;
                    valB = b.avgInterval || 999;
                    if (sortConfig.key === 'frequency') return (valA - valB) * (dir * -1); 
                    break;
                case 'city':
                    return a.city.localeCompare(b.city) * dir;
                case 'name':
                    return a.name.localeCompare(b.name) * dir;
                default:
                    valA = a.totalRevenue;
                    valB = b.totalRevenue;
            }
            return (valA - valB) * dir;
        });
    }, [stats, searchTerm, regionFilter, cityFilter, sortConfig, archivedCustomers, lytdMap]);

    const getRevenueDisplay = (customer) => {
        if (viewMetric === 'lifetime') return customer.totalRevenue;
        return customer[`revenue_${viewMetric}`] || 0;
    };

    return (
        <div className="flex flex-col h-full bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden transition-colors duration-200">
            
            {/* 1. HEADER & CONTROLS */}
            <div className="p-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50/80 dark:bg-gray-900/50 space-y-3 z-10 shrink-0">
                
                {/* Search & Actions */}
                <div className="flex gap-2">
                    <div className="relative flex-1">
                        <Icons.Search className="w-4 h-4 absolute left-3 top-2.5 text-gray-400 dark:text-gray-500"/>
                        <input 
                            type="text" 
                            placeholder="Search name or city..." 
                            className="w-full pl-9 pr-2 py-2 border border-gray-200 dark:border-gray-600 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none transition-all bg-white dark:bg-gray-700 text-gray-900 dark:text-white placeholder-gray-400"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                    </div>
                    
                    <button 
                        onClick={onOpenMerge} 
                        className="flex items-center justify-center px-3 py-2 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/30 transition-all shadow-sm" 
                        title="Merge Duplicate Customers"
                    >
                        <Icons.GitCompare className="w-4 h-4" />
                    </button>

                    <label className="flex items-center justify-center px-3 py-2 bg-white dark:bg-gray-700 border border-dashed border-gray-300 dark:border-gray-500 rounded-lg text-gray-500 dark:text-gray-400 hover:text-blue-600 hover:border-blue-400 cursor-pointer transition-all shadow-sm" title="Upload Contacts CSV">
                        <Icons.Upload className="w-4 h-4" />
                        <input type="file" multiple accept=".csv" className="hidden" onChange={onUploadContacts} />
                    </label>
                </div>

                {/* Geo Filters */}
                <div className="flex gap-2">
                    <select 
                        className="w-1/2 p-2 border border-gray-200 dark:border-gray-600 rounded-lg text-xs font-bold text-gray-700 dark:text-gray-200 outline-none bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500" 
                        value={regionFilter} 
                        onChange={(e) => { setRegionFilter(e.target.value); setCityFilter('All'); }}
                    >
                        <option value="All">All Regions</option>
                        <option value="Kootenays">Kootenays</option>
                        <option value="West & Okanagan">West & Okanagan</option>
                        <option value="Alberta/Other">Alberta/Other</option>
                    </select>
                    <select 
                        className="w-1/2 p-2 border border-gray-200 dark:border-gray-600 rounded-lg text-xs font-bold text-gray-700 dark:text-gray-200 outline-none bg-white dark:bg-gray-700 focus:ring-2 focus:ring-blue-500" 
                        value={cityFilter} 
                        onChange={(e) => setCityFilter(e.target.value)}
                    >
                        <option value="All">All Cities</option>
                        {[...new Set(stats.topCustomers.filter(c => regionFilter === 'All' || getRegion(c.city) === regionFilter).map(c => c.city))].sort().map(city => <option key={city} value={city}>{city}</option>)}
                    </select>
                </div>

                {/* Sort Row */}
                <div className="flex items-center gap-2 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 p-1 rounded-lg">
                    <div className="flex-1 flex items-center">
                        <span className="text-[10px] uppercase font-bold text-gray-400 pl-2 pr-1">Sort:</span>
                        <select 
                            className="bg-transparent text-xs font-bold text-gray-700 dark:text-gray-200 focus:outline-none cursor-pointer py-1 w-full" 
                            value={sortConfig.key} 
                            onChange={(e) => setSortConfig({ ...sortConfig, key: e.target.value })}
                        >
                            <option value="revenue_current">Current YTD</option>
                            <option value="growth">YTD Growth %</option>
                            <option value="recency">Last Order</option>
                            <option value="revenue_lifetime">Lifetime Rev</option>
                            <option value="frequency">Avg Frequency</option>
                            <option value="name">Name (A-Z)</option>
                        </select>
                    </div>
                    <button 
                        onClick={() => setSortConfig({ ...sortConfig, direction: sortConfig.direction === 'asc' ? 'desc' : 'asc' })} 
                        className="p-1.5 hover:bg-gray-100 dark:hover:bg-gray-600 rounded text-gray-600 dark:text-gray-300 transition-colors border-l border-gray-100 dark:border-gray-600"
                    >
                        {sortConfig.direction === 'asc' ? <Icons.ArrowUp className="w-3 h-3"/> : <Icons.ArrowDown className="w-3 h-3"/>}
                    </button>
                </div>

                {/* Year Pills */}
                <div className="flex bg-gray-100 dark:bg-gray-700 p-0.5 rounded-lg overflow-x-auto scrollbar-hide">
                    <button onClick={() => setViewMetric('lifetime')} className={`flex-1 px-2 py-1 text-[10px] font-bold rounded-md transition-all whitespace-nowrap ${viewMetric === 'lifetime' ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}>Lifetime</button>
                    {stats.years.slice(-3).reverse().map(year => (
                        <button key={year} onClick={() => setViewMetric(year)} className={`flex-1 px-2 py-1 text-[10px] font-bold rounded-md transition-all ml-1 ${viewMetric === parseInt(year) ? 'bg-white dark:bg-gray-600 text-blue-600 dark:text-blue-300 shadow-sm' : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'}`}>{year}</button>
                    ))}
                </div>
                
                <div className="text-[10px] font-bold text-gray-400 dark:text-gray-500 px-1 text-right">{filteredCustomers.length} Customers Found</div>
            </div>

            {/* 2. CUSTOMER LIST */}
            <div className="flex-1 overflow-y-auto p-2 space-y-2 bg-gray-50/30 dark:bg-gray-900/50">
                {filteredCustomers.map(c => {
                    const isSelected = selectedCustomer === c.name;
                    
                    // Logic for display
                    const daysSince = Math.floor((stats.maxDate - c.lastOrder) / (1000 * 60 * 60 * 24));
                    const curYear = stats.years[stats.years.length - 1];
                    const curRevYTD = c[`revenue_${curYear}`] || 0;
                    const prevRevLYTD = lytdMap[c.name] || 0;
                    
                    // Comparison Logic (YTD vs LYTD)
                    const diff = curRevYTD - prevRevLYTD;
                    const pct = prevRevLYTD > 0 ? diff / prevRevLYTD : (curRevYTD > 0 ? 1 : 0);
                    
                    const aov = c.orderCount > 0 ? c.totalRevenue / c.orderCount : 0;
                    const isRisk = daysSince > 90;
                    
                    return (
                        <div 
                            key={c.name}
                            onClick={() => onSelectCustomer(c.name)}
                            className={`p-3 rounded-xl cursor-pointer border transition-all duration-200 group relative overflow-hidden ${
                                isSelected 
                                ? 'bg-blue-600 border-blue-600 shadow-lg transform scale-[1.01]' 
                                : 'bg-white dark:bg-gray-800 border-gray-100 dark:border-gray-700 hover:border-blue-300 dark:hover:border-blue-500 hover:shadow-md'
                            }`}
                        >
                            {/* TOP ROW: Name & Active Dot */}
                            <div className="flex justify-between items-start mb-1 relative z-10">
                                <h4 className={`text-sm font-bold truncate pr-2 flex items-center ${isSelected ? 'text-white' : 'text-gray-800 dark:text-white'}`}>
                                    <span className={`w-2 h-2 rounded-full mr-2 ${isRisk ? 'bg-red-500' : 'bg-green-500'}`}></span>
                                    {c.name}
                                </h4>
                                {c.paretoClass === 'A' && (
                                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold ${isSelected ? 'bg-blue-500 text-blue-100' : 'bg-amber-100 text-amber-700 dark:bg-amber-900/50 dark:text-amber-400'}`}>
                                        <Icons.Crown className="w-3 h-3 mr-1" /> A
                                    </span>
                                )}
                            </div>

                            {/* SECOND ROW: City & Recency */}
                            <div className="flex justify-between items-center mb-2 relative z-10 pl-4">
                                <div className={`text-xs truncate max-w-[120px] ${isSelected ? 'text-blue-200' : 'text-gray-500 dark:text-gray-400'}`}>{c.city}</div>
                                <div className={`text-[10px] font-bold ${isSelected ? 'text-blue-100' : isRisk ? 'text-red-500 dark:text-red-400' : 'text-green-600 dark:text-green-400'}`}>
                                    {daysSince} days ago
                                </div>
                            </div>

                            {/* METRICS BAR */}
                            <div className={`grid grid-cols-3 gap-1 py-1.5 px-1 rounded-lg mb-2 relative z-10 ${isSelected ? 'bg-blue-700/50' : 'bg-gray-50 dark:bg-gray-700/50'}`}>
                                
                                {/* 1. YTD Revenue & Comparison */}
                                <div className="text-center border-r border-black/5 dark:border-white/10">
                                    <div className={`text-[9px] font-bold ${isSelected ? 'text-blue-200' : 'text-gray-400 dark:text-gray-500'} uppercase`}>
                                        {curYear} YTD
                                    </div>
                                    <div className={`text-[10px] font-extrabold ${isSelected ? 'text-white' : 'text-gray-800 dark:text-white'}`}>
                                        {formatCurrency(curRevYTD)}
                                    </div>
                                    <div className={`text-[9px] font-bold ${isSelected ? (diff >= 0 ? 'text-green-300' : 'text-red-300') : (diff >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500 dark:text-red-400')}`}>
                                        {diff > 0 ? '+' : ''}{formatPercent(pct)}
                                    </div>
                                </div>
                                
                                {/* 2. Frequency */}
                                <div className="text-center border-r border-black/5 dark:border-white/10 flex flex-col justify-center">
                                    <div className={`text-[9px] font-bold ${isSelected ? 'text-blue-200' : 'text-gray-400 dark:text-gray-500'} uppercase`}>Freq</div>
                                    <div className={`text-[10px] font-bold ${isSelected ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}>
                                        {Math.round(c.avgInterval || 0)} Days
                                    </div>
                                </div>
                                
                                {/* 3. AOV */}
                                <div className="text-center flex flex-col justify-center">
                                    <div className={`text-[9px] font-bold ${isSelected ? 'text-blue-200' : 'text-gray-400 dark:text-gray-500'} uppercase`}>AOV</div>
                                    <div className={`text-[10px] font-bold ${isSelected ? 'text-white' : 'text-gray-700 dark:text-gray-200'}`}>
                                        ${Math.round(aov/100)*100}
                                    </div>
                                </div>
                            </div>

                            {/* BOTTOM ROW: Selected Metric */}
                            <div className={`flex justify-between items-center pt-1 border-t relative z-10 ${isSelected ? 'border-blue-500' : 'border-gray-50 dark:border-gray-700'}`}>
                                <div className={`text-[10px] uppercase tracking-wider ${isSelected ? 'text-blue-300' : 'text-gray-400 dark:text-gray-500'}`}>
                                    {viewMetric === 'lifetime' ? 'LTV' : viewMetric}
                                </div>
                                <div className={`text-sm font-extrabold ${isSelected ? 'text-white' : 'text-gray-900 dark:text-white'}`}>
                                    {formatCurrency(getRevenueDisplay(c))}
                                </div>
                            </div>
                        </div>
                    );
                })}
                {filteredCustomers.length === 0 && <div className="p-8 text-center text-gray-400 text-sm">No customers match your filters.</div>}
            </div>
        </div>
    );
};

export default CustomerList;