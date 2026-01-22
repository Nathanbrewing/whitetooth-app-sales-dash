import React, { useState, useEffect, useMemo, useRef } from 'react';
import { formatCurrency, formatPercent } from '../utils';

// --- INTERNAL ICONS (Safe Fallbacks) ---
const UploadIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/></svg>
);
const MergeIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m8 6 4-4 4 4"/><path d="M12 2v10.3a4 4 0 0 1-1.172 2.872L4 22"/><path d="m20 22-5-5"/></svg>
);
const ArrowRightIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
);
const ArrowLeftIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>
);
const RouteIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>
);
const MapIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/><line x1="9" x2="9" y1="3" y2="18"/><line x1="15" x2="15" y1="6" y2="21"/></svg>
);
const SearchIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
);
const FileTextIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>
);
const PackageIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m7.5 4.27 9 5.15"/><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22v-10"/></svg>
);
const EditIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
);
const TrendingUpIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></svg>
);
const BoxIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" x2="12" y1="22.08" y2="12"/></svg>
);
const TruckIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>
);
const DollarSignIcon = (props) => (
    <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="12" x2="12" y1="1" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
);

const ShippingCalculator = ({ stats }) => {
    const [activeTab, setActiveTab] = useState('analysis'); 
    const [selectedCity, setSelectedCity] = useState(null);
    const fileInputRef = useRef(null);
    const [citySearch, setCitySearch] = useState(''); 
    
    // Merge Tool State
    const [mergeSource, setMergeSource] = useState('');
    const [mergeTarget, setMergeTarget] = useState('');

    const [config, setConfig] = useState(() => {
        const saved = localStorage.getItem('whitetooth_logistics_v10');
        return saved ? JSON.parse(saved) : {
            shippingRates: {
                standeven: { k50: 18.00, k30: 12.00, k20: 10.00, flat: 2.50 }, 
                self: { k50: 5.00, k30: 4.00, k20: 3.00, flat: 0.50 } 
            },
            materials: {
                can: 0.28, lid: 0.04, label: 0.15, holder: 0.18, flat: 0.65, 
                kegCollar: 0.50, kegCap: 0.10
            },
            liquid: { default_per_L: 1.50, styles: {} },
            imported_costs: {},
            citySpecifics: {},
            aliases: {} 
        };
    });

    useEffect(() => {
        localStorage.setItem('whitetooth_logistics_v10', JSON.stringify(config));
    }, [config]);

    // --- MERGE LOGIC ---
    const executeMerge = () => {
        if (!mergeSource || !mergeTarget || mergeSource === mergeTarget) return;
        
        setConfig(prev => {
            const newCosts = { ...prev.imported_costs };
            const newAliases = { ...prev.aliases };
            
            const sourceData = newCosts[mergeSource] || {};
            const targetData = newCosts[mergeTarget] || {};
            
            newCosts[mergeTarget] = { ...sourceData, ...targetData };
            delete newCosts[mergeSource];
            newAliases[mergeSource] = mergeTarget;

            return { ...prev, imported_costs: newCosts, aliases: newAliases };
        });

        setMergeSource('');
        alert(`Merged '${mergeSource}' into '${mergeTarget}'.`);
    };

    // --- HELPER: RESOLVE STYLE NAME ---
    const resolveStyle = (rawName) => {
        if (!rawName) return "Unknown";
        if (config.aliases[rawName]) return config.aliases[rawName];
        return rawName;
    };

    const getCityConfig = (city) => {
        const specific = config.citySpecifics[city] || {};
        let zone = specific.zone;
        if (!zone) {
            const defaultSelf = ['Golden', 'Revelstoke', 'Invermere', 'Radium', 'Field', 'Radium Hot Springs'];
            zone = defaultSelf.includes(city) ? 'self' : 'standeven';
        }
        const base = config.shippingRates[zone];
        return {
            zone: zone,
            k50: specific.k50 !== undefined ? specific.k50 : base.k50,
            k30: specific.k30 !== undefined ? specific.k30 : base.k30,
            flat: specific.flat !== undefined ? specific.flat : base.flat
        };
    };

    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const lines = event.target.result.split('\n');
                const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
                const prodIdx = headers.indexOf('Product');
                const varIdx = headers.indexOf('Variant');
                const costIdx = headers.indexOf('Unit Cost');

                if (prodIdx === -1 || costIdx === -1) { alert("Error: CSV missing columns."); return; }

                const newCosts = { ...config.imported_costs };
                let count = 0;

                for (let i = 1; i < lines.length; i++) {
                    const row = [];
                    let start = 0, inQuote = false;
                    for (let c = 0; c < lines[i].length; c++) {
                        if (lines[i][c] === '"') inQuote = !inQuote;
                        else if (lines[i][c] === ',' && !inQuote) {
                            row.push(lines[i].substring(start, c).replace(/^"|"$/g, '').trim());
                            start = c + 1;
                        }
                    }
                    row.push(lines[i].substring(start).replace(/^"|"$/g, '').trim());

                    if (row.length < costIdx) continue;
                    
                    let product = row[prodIdx];
                    if (config.aliases[product]) product = config.aliases[product];

                    const variant = row[varIdx];
                    const cost = parseFloat(row[costIdx]);

                    if (!product || isNaN(cost)) continue;

                    let type = null;
                    if (variant.includes('50L')) type = 'k50';
                    else if (variant.includes('30L')) type = 'k30';
                    else if (variant.includes('four-pack')) type = 'pack4'; 
                    else if (variant.includes('six-pack')) type = 'pack6';  

                    if (type) {
                        if (!newCosts[product]) newCosts[product] = {};
                        newCosts[product][type] = cost;
                        count++;
                    }
                }
                setConfig(prev => ({ ...prev, imported_costs: newCosts }));
                alert(`Imported costs for ${count} items.`);
            } catch (err) { alert("Failed to parse CSV."); }
        };
        reader.readAsText(file);
    };

    const updateGlobalShipping = (type, key, val) => setConfig(prev => ({ ...prev, shippingRates: { ...prev.shippingRates, [type]: { ...prev.shippingRates[type], [key]: parseFloat(val) || 0 } } }));
    const updateFixedCost = (style, type, val) => setConfig(prev => ({ ...prev, imported_costs: { ...prev.imported_costs, [style]: { ...(prev.imported_costs[style] || {}), [type]: parseFloat(val) || 0 } } }));
    
    const updateCityRate = (city, field, val) => {
        const valNum = val === '' ? undefined : parseFloat(val);
        setConfig(prev => {
            const current = prev.citySpecifics[city] || {};
            if (!current.zone) {
                const defaultSelf = ['Golden', 'Revelstoke', 'Invermere', 'Radium', 'Field', 'Radium Hot Springs'];
                current.zone = defaultSelf.includes(city) ? 'self' : 'standeven';
            }
            return { ...prev, citySpecifics: { ...prev.citySpecifics, [city]: { ...current, [field]: valNum } } };
        });
    };

    const toggleCityZone = (city) => {
        const currentZone = getCityConfig(city).zone;
        updateCityRate(city, 'zone', currentZone === 'self' ? 'standeven' : 'self');
    };

    const calculateCosts = (item) => {
        const qty = item.quantity;
        const size = item.size.toLowerCase();
        let type = 'pack4'; 
        let flatsEquivalent = 0.166; 

        if (size.includes('50l')) { type = 'k50'; flatsEquivalent = 1; }
        else if (size.includes('30l')) { type = 'k30'; flatsEquivalent = 1; }
        else if (size.includes('20l')) { type = 'k20'; flatsEquivalent = 1; }
        else if (size.includes('6-pack')) { type = 'pack6'; flatsEquivalent = 0.25; } 
        
        const cityRates = getCityConfig(item.city);
        let unitShipping = 0;
        if (type === 'k50') unitShipping = cityRates.k50;
        else if (type === 'k30') unitShipping = cityRates.k30;
        else if (type === 'k20') unitShipping = cityRates.k30 * 0.8;
        else unitShipping = cityRates.flat * flatsEquivalent;
        const totalShipping = unitShipping * qty;

        // RESOLVE ALIAS HERE
        const realStyle = resolveStyle(item.style);
        let unitCOGS = 0;
        const imported = config.imported_costs[realStyle];
        
        if (imported && imported[type] > 0) {
            unitCOGS = imported[type];
        } else {
            const costPerL = config.liquid.styles[realStyle] || config.liquid.default_per_L;
            const m = config.materials;
            const litresPerUnit = item.litres / qty; 
            const liquidCost = litresPerUnit * costPerL;
            let packCost = 0;
            if (type.startsWith('k')) packCost = m.kegCollar + m.kegCap;
            else if (type === 'pack4') packCost = (4 * (m.can + m.lid + m.label)) + m.holder + (m.flat / 6);
            else if (type === 'pack6') packCost = (6 * (m.can + m.lid + m.label)) + m.holder + (m.flat / 4);
            unitCOGS = liquidCost + packCost;
        }

        return { shippingCost: totalShipping, productionCost: unitCOGS * qty, isThirdParty: cityRates.zone === 'standeven' };
    };

    const analysis = useMemo(() => {
        if (!stats) return null;
        
        const cityGroups = {};
        const customerGroups = {};
        let totalRev = 0, totalCOGS = 0, totalShip = 0;

        // --- NEW: USE LAST 12 MONTHS INSTEAD OF CURRENT YEAR ---
        const oneYearAgo = (stats.maxDate || Date.now()) - (365 * 24 * 60 * 60 * 1000);

        stats.allItems.forEach(item => {
            // Filter: Must be within the last 365 days
            if (item.date < oneYearAgo) return;

            const costs = calculateCosts(item);
            const inv = stats.allInvoices.find(i => i.invoiceId === item.invoiceId);
            // Safety: Handle invoice missing or zero liters to prevent NaN
            const invTotalLitres = stats.allItems.filter(i => i.invoiceId === item.invoiceId).reduce((a,b)=>a+b.litres,0) || 1;
            const itemRev = inv ? (item.litres / invTotalLitres) * inv.subtotal : 0;

            if (!cityGroups[item.city]) {
                cityGroups[item.city] = { 
                    city: item.city, revenue: 0, cogs: 0, shipping: 0,
                    is3rdParty: costs.isThirdParty, units: { kegs:0, packs:0 }
                };
            }
            const g = cityGroups[item.city];
            g.revenue += itemRev;
            g.cogs += costs.productionCost;
            g.shipping += costs.shippingCost;
            g.is3rdParty = costs.isThirdParty; 
            if(item.size.toLowerCase().includes('keg')) g.units.kegs += item.quantity; else g.units.packs += item.quantity;

            const custKey = `${item.city}||${item.customer}`;
            if (!customerGroups[custKey]) {
                customerGroups[custKey] = {
                    name: item.customer, city: item.city, revenue: 0, cogs: 0, shipping: 0, units: { kegs:0, packs:0 }
                };
            }
            const c = customerGroups[custKey];
            c.revenue += itemRev;
            c.cogs += costs.productionCost;
            c.shipping += costs.shippingCost;
            if(item.size.toLowerCase().includes('keg')) c.units.kegs += item.quantity; else c.units.packs += item.quantity;

            totalRev += itemRev;
            totalCOGS += costs.productionCost;
            totalShip += costs.shippingCost;
        });

        const tableData = Object.values(cityGroups).map(c => ({
            ...c,
            netProfit: c.revenue - c.cogs - c.shipping,
            marginPct: c.revenue > 0 ? ((c.revenue - c.cogs - c.shipping) / c.revenue) : 0
        })).sort((a,b) => b.is3rdParty - a.is3rdParty || a.marginPct - b.marginPct);

        const customerData = Object.values(customerGroups).map(c => ({
            ...c,
            netProfit: c.revenue - c.cogs - c.shipping,
            marginPct: c.revenue > 0 ? ((c.revenue - c.cogs - c.shipping) / c.revenue) : 0
        }));

        return { tableData, customerData, totals: { totalRev, totalCOGS, totalShip, netProfit: totalRev - totalCOGS - totalShip } };

    }, [stats, config]);

    // --- UPDATED LIST BUILDERS ---
    const rawStyles = useMemo(() => {
        const fromStats = stats.topStyles ? stats.topStyles.map(s => s.name) : [];
        const fromImport = Object.keys(config.imported_costs || {});
        const unique = new Set([...fromStats, ...fromImport]);
        return Array.from(unique).filter(s => !config.aliases[s]).sort();
    }, [stats, config]);

    const resolvedStyles = useMemo(() => {
        const fromStats = stats.topStyles ? stats.topStyles.map(s => resolveStyle(s.name)) : [];
        const fromImport = Object.keys(config.imported_costs || {});
        const unique = new Set([...fromStats, ...fromImport]);
        return Array.from(unique).sort();
    }, [stats, config]);

    const allCities = useMemo(() => {
        if (!stats) return [];
        return Array.from(new Set(stats.allItems.map(i => i.city))).sort();
    }, [stats]);

    if (activeTab === 'settings') {
        return (
            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-lg border border-gray-100 dark:border-gray-700 max-w-6xl mx-auto animate-fade-in">
                <div className="flex justify-between items-center mb-6">
                    <h3 className="text-xl font-bold text-gray-800 dark:text-white">Advanced Cost Configuration</h3>
                    <div className="flex gap-4">
                        <label className="flex items-center px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-bold rounded-lg cursor-pointer transition-colors shadow-sm">
                            <UploadIcon className="w-4 h-4 mr-2"/> Import Ollie Ops CSV
                            <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleFileUpload} />
                        </label>
                        <button onClick={() => setActiveTab('analysis')} className="text-sm font-bold text-blue-600 dark:text-blue-400 hover:underline">Back to Report</button>
                    </div>
                </div>

                {/* --- MERGE TOOL --- */}
                <div className="bg-blue-50 dark:bg-blue-900/30 p-5 rounded-xl border border-blue-200 dark:border-blue-800 mb-6">
                    <h4 className="text-sm font-bold text-blue-800 dark:text-blue-300 uppercase mb-3 flex items-center"><MergeIcon className="w-4 h-4 mr-2"/> Merge Duplicate Styles</h4>
                    <div className="flex flex-col md:flex-row gap-4 items-end">
                        <div className="flex-1 w-full">
                            <label className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1 block">Duplicate / Messy Name (Source)</label>
                            <select className="w-full text-sm border border-blue-300 dark:border-blue-700 rounded p-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 outline-none" value={mergeSource} onChange={e => setMergeSource(e.target.value)}>
                                <option value="">Select Style to Remove...</option>
                                {rawStyles.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                        <div className="flex items-center pb-2 text-blue-400"><ArrowRightIcon className="w-5 h-5"/></div>
                        <div className="flex-1 w-full">
                            <label className="text-xs font-bold text-blue-600 dark:text-blue-400 mb-1 block">Master Name (Target)</label>
                            <select className="w-full text-sm border border-blue-300 dark:border-blue-700 rounded p-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 outline-none" value={mergeTarget} onChange={e => setMergeTarget(e.target.value)}>
                                <option value="">Select Master Style...</option>
                                {resolvedStyles.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>
                        <button 
                            onClick={executeMerge}
                            disabled={!mergeSource || !mergeTarget || mergeSource === mergeTarget}
                            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:dark:bg-gray-700 text-white font-bold py-2 px-6 rounded-lg transition-colors"
                        >
                            Merge
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
                    <div className="bg-gray-50 dark:bg-gray-900/50 p-5 rounded-xl border border-gray-200 dark:border-gray-700">
                        <h4 className="text-sm font-bold text-gray-700 dark:text-gray-300 uppercase mb-4 flex items-center"><RouteIcon className="w-4 h-4 mr-2"/> Global Base Rates</h4>
                        <div className="space-y-4">
                            <div>
                                <div className="text-xs font-bold text-gray-400 uppercase mb-2">3rd Party (Standeven)</div>
                                <div className="space-y-2">
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-gray-600 dark:text-gray-400">50L Keg</span>
                                        <div className="relative w-20"><span className="absolute left-2 top-1 text-gray-400">$</span><input type="number" className="w-full pl-5 py-0.5 border rounded text-right font-bold bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-800 dark:text-gray-200" value={config.shippingRates.standeven.k50} onChange={e=>updateGlobalShipping('standeven', 'k50', e.target.value)}/></div>
                                    </div>
                                    <div className="flex justify-between items-center text-sm">
                                        <span className="text-gray-600 dark:text-gray-400">Flat (24 Cans)</span>
                                        <div className="relative w-20"><span className="absolute left-2 top-1 text-gray-400">$</span><input type="number" className="w-full pl-5 py-0.5 border rounded text-right font-bold bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-800 dark:text-gray-200" value={config.shippingRates.standeven.flat} onChange={e=>updateGlobalShipping('standeven', 'flat', e.target.value)}/></div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-purple-50 dark:bg-purple-900/20 p-5 rounded-xl border border-purple-200 dark:border-purple-900/50 lg:col-span-2">
                        <h4 className="text-sm font-bold text-purple-800 dark:text-purple-300 uppercase mb-4 flex items-center"><MapIcon className="w-4 h-4 mr-2"/> City Specific Rates</h4>
                        
                        <div className="relative mb-2">
                            <input type="text" placeholder="Search cities..." className="w-full px-3 py-1.5 text-sm border border-purple-200 dark:border-purple-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-purple-300" value={citySearch} onChange={e => setCitySearch(e.target.value)}/>
                            <SearchIcon className="w-4 h-4 text-purple-300 absolute right-3 top-2"/>
                        </div>
                        
                        <div className="overflow-y-auto h-64 bg-white dark:bg-gray-800 border border-purple-100 dark:border-purple-900/50 rounded-lg shadow-sm">
                            <table className="min-w-full text-xs">
                                <thead className="bg-purple-100 dark:bg-purple-900/50 text-purple-800 dark:text-purple-200 font-bold sticky top-0">
                                    <tr>
                                        <th className="px-3 py-2 text-left">City</th>
                                        <th className="px-2 py-2 text-center">Zone</th>
                                        <th className="px-2 py-2 text-right">50L Cost</th>
                                        <th className="px-2 py-2 text-right">30L Cost</th>
                                        <th className="px-2 py-2 text-right">Flat Cost</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-purple-50 dark:divide-gray-700">
                                    {allCities.filter(c => c.toLowerCase().includes(citySearch.toLowerCase())).map(city => {
                                        const rates = getCityConfig(city);
                                        const specific = config.citySpecifics[city] || {};
                                        return (
                                            <tr key={city} className="hover:bg-purple-50 dark:hover:bg-purple-900/30">
                                                <td className="px-3 py-2 font-medium text-gray-700 dark:text-gray-300">{city}</td>
                                                <td className="px-2 py-2 text-center cursor-pointer" onClick={() => toggleCityZone(city)}>
                                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${rates.zone === 'self' ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/50 dark:text-blue-300' : 'bg-orange-100 text-orange-700 dark:bg-orange-900/50 dark:text-orange-300'}`}>{rates.zone === 'self' ? 'Self' : '3rd Pty'}</span>
                                                </td>
                                                <td className="px-2 py-2"><input type="number" step="0.5" placeholder={config.shippingRates[rates.zone].k50} className={`w-16 text-right px-1 border rounded bg-transparent outline-none focus:ring-1 ${specific.k50 ? 'border-purple-400 bg-purple-50 dark:bg-purple-900/50 font-bold text-purple-900 dark:text-purple-100' : 'border-gray-200 dark:border-gray-600 text-gray-400'}`} value={specific.k50 !== undefined ? specific.k50 : ''} onChange={(e) => updateCityRate(city, 'k50', e.target.value)} /></td>
                                                <td className="px-2 py-2"><input type="number" step="0.5" placeholder={config.shippingRates[rates.zone].k30} className={`w-16 text-right px-1 border rounded bg-transparent outline-none focus:ring-1 ${specific.k30 ? 'border-purple-400 bg-purple-50 dark:bg-purple-900/50 font-bold text-purple-900 dark:text-purple-100' : 'border-gray-200 dark:border-gray-600 text-gray-400'}`} value={specific.k30 !== undefined ? specific.k30 : ''} onChange={(e) => updateCityRate(city, 'k30', e.target.value)} /></td>
                                                <td className="px-2 py-2"><input type="number" step="0.5" placeholder={config.shippingRates[rates.zone].flat} className={`w-16 text-right px-1 border rounded bg-transparent outline-none focus:ring-1 ${specific.flat ? 'border-purple-400 bg-purple-50 dark:bg-purple-900/50 font-bold text-purple-900 dark:text-purple-100' : 'border-gray-200 dark:border-gray-600 text-gray-400'}`} value={specific.flat !== undefined ? specific.flat : ''} onChange={(e) => updateCityRate(city, 'flat', e.target.value)} /></td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>

                <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
                    <h4 className="text-lg font-bold text-gray-800 dark:text-white mb-4 flex items-center"><FileTextIcon className="w-5 h-5 mr-2 text-green-600"/> Master Cost List (Per Unit)</h4>
                    <div className="overflow-x-auto max-h-96 rounded-lg border border-gray-200 dark:border-gray-700">
                        <table className="min-w-full text-sm border-collapse">
                            <thead className="bg-gray-100 dark:bg-gray-900 text-xs text-gray-500 dark:text-gray-400 uppercase sticky top-0">
                                <tr>
                                    <th className="px-4 py-3 text-left">Beer Style</th>
                                    <th className="px-4 py-3 text-right w-24">50L Keg</th>
                                    <th className="px-4 py-3 text-right w-24">30L Keg</th>
                                    <th className="px-4 py-3 text-right w-24">4-Pack</th>
                                    <th className="px-4 py-3 text-right w-24">6-Pack</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700 bg-white dark:bg-gray-800">
                                {resolvedStyles.map((style, i) => {
                                    const c = config.imported_costs[style] || {};
                                    return (
                                        <tr key={i} className="hover:bg-gray-50 dark:hover:bg-gray-700/50">
                                            <td className="px-4 py-2 font-medium text-gray-800 dark:text-gray-200">{style}</td>
                                            {['k50','k30','pack4','pack6'].map(type => (
                                                <td key={type} className="px-4 py-2"><input type="number" step="0.01" placeholder="-" className={`w-full text-right p-1 border rounded bg-transparent outline-none focus:ring-1 ${c[type] ? 'border-green-300 dark:border-green-700 bg-green-50 dark:bg-green-900/20 font-bold text-green-800 dark:text-green-300' : 'border-gray-200 dark:border-gray-600 text-gray-400'}`} value={c[type] || ''} onChange={(e) => updateFixedCost(style, type, e.target.value)} /></td>
                                            ))}
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        );
    }

    if (!stats) return <div className="p-10 text-center text-gray-400">Loading Data...</div>;

    return (
        <div className="space-y-6 h-full flex flex-col">
            <div className="bg-white dark:bg-gray-800 p-6 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 flex justify-between items-center shrink-0">
                <div>
                    <h2 className="text-xl font-bold text-gray-800 dark:text-white flex items-center"><PackageIcon className="w-6 h-6 mr-2 text-blue-600 dark:text-blue-400"/> Logistics Profitability</h2>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Net Margin Analysis (Last 12 Months)</p>
                </div>
                <button onClick={() => setActiveTab('settings')} className="flex items-center px-4 py-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 text-sm font-bold rounded-lg transition-colors"><EditIcon className="w-4 h-4 mr-2"/> Edit Costs</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 shrink-0">
                <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                        <div className="text-xs font-bold text-gray-400 uppercase">Total Revenue</div>
                        <div className="p-1.5 bg-blue-50 dark:bg-blue-900/30 rounded text-blue-600 dark:text-blue-400"><TrendingUpIcon className="w-4 h-4"/></div>
                    </div>
                    <div className="text-2xl font-extrabold text-gray-900 dark:text-white">{formatCurrency(analysis.totals.totalRev)}</div>
                </div>
                <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                        <div className="text-xs font-bold text-gray-400 uppercase">Total COGS</div>
                        <div className="p-1.5 bg-gray-50 dark:bg-gray-700 rounded text-gray-600 dark:text-gray-400"><BoxIcon className="w-4 h-4"/></div>
                    </div>
                    <div className="text-2xl font-extrabold text-gray-700 dark:text-gray-300">{formatCurrency(analysis.totals.totalCOGS)}</div>
                </div>
                <div className="bg-white dark:bg-gray-800 p-5 rounded-xl border border-gray-100 dark:border-gray-700 shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                        <div className="text-xs font-bold text-red-400 uppercase">Shipping Costs</div>
                        <div className="p-1.5 bg-red-50 dark:bg-red-900/30 rounded text-red-500 dark:text-red-400"><TruckIcon className="w-4 h-4"/></div>
                    </div>
                    <div className="text-2xl font-extrabold text-red-600 dark:text-red-400">{formatCurrency(analysis.totals.totalShip)}</div>
                </div>
                <div className="bg-green-50 dark:bg-green-900/20 p-5 rounded-xl border border-green-200 dark:border-green-800 shadow-sm transition-all hover:shadow-md">
                    <div className="flex items-center justify-between mb-2">
                        <div className="text-xs font-bold text-green-700 dark:text-green-400 uppercase">Net Profit</div>
                        <div className="p-1.5 bg-green-100 dark:bg-green-900/50 rounded text-green-700 dark:text-green-300"><DollarSignIcon className="w-4 h-4"/></div>
                    </div>
                    <div className="text-2xl font-extrabold text-green-700 dark:text-green-400">{formatCurrency(analysis.totals.netProfit)}</div>
                    <div className="text-xs font-bold text-green-600 dark:text-green-500 mt-1">{formatPercent(analysis.totals.netProfit / analysis.totals.totalRev)} Margin</div>
                </div>
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden flex-1 flex flex-col min-h-0">
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 flex justify-between items-center shrink-0">
                    {selectedCity ? (
                        <div className="flex items-center">
                            <button onClick={() => setSelectedCity(null)} className="mr-3 text-gray-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"><ArrowLeftIcon className="w-5 h-5"/></button>
                            <div>
                                <h3 className="text-lg font-bold text-gray-800 dark:text-white">{selectedCity}</h3>
                                <div className="text-xs text-gray-500 dark:text-gray-400">Customer Breakdown</div>
                            </div>
                        </div>
                    ) : (
                        <>
                            <h3 className="text-sm font-bold text-gray-700 dark:text-gray-200 uppercase">Profitability by City</h3>
                            <div className="flex gap-4 text-xs font-bold text-gray-600 dark:text-gray-400">
                                <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-orange-500 mr-2"></span> 3rd Party</span>
                                <span className="flex items-center"><span className="w-2 h-2 rounded-full bg-blue-500 mr-2"></span> Self Distro</span>
                            </div>
                        </>
                    )}
                </div>
                
                <div className="overflow-auto flex-1">
                    <table className="min-w-full text-sm">
                        <thead className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400 uppercase sticky top-0 z-10">
                            <tr>
                                <th className="px-6 py-3 text-left">{selectedCity ? 'Customer Name' : 'City'}</th>
                                <th className="px-4 py-3 text-right">Volume Mix</th>
                                <th className="px-4 py-3 text-right">Revenue</th>
                                <th className="px-4 py-3 text-right">COGS</th>
                                <th className="px-4 py-3 text-right text-red-600 dark:text-red-400">Shipping</th>
                                <th className="px-4 py-3 text-right text-green-700 dark:text-green-400">Net Profit</th>
                                <th className="px-6 py-3 text-right w-32">Margin %</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                            {(selectedCity 
                                ? analysis.customerData.filter(c => c.city === selectedCity).sort((a,b) => a.netProfit - b.netProfit)
                                : analysis.tableData
                            ).map((row, i) => (
                                <tr 
                                    key={i} 
                                    className={`group transition-colors ${!selectedCity ? 'cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-700/50' : 'hover:bg-gray-50 dark:hover:bg-gray-700/30'} ${!selectedCity && row.is3rdParty ? 'bg-orange-50/20 dark:bg-orange-900/10' : ''}`}
                                    onClick={() => !selectedCity && setSelectedCity(row.city)}
                                >
                                    <td className="px-6 py-4">
                                        <div className="flex items-center">
                                            {!selectedCity && <div className={`w-1.5 h-8 rounded mr-3 ${row.is3rdParty ? 'bg-orange-400' : 'bg-blue-400'}`}></div>}
                                            <div>
                                                <div className="font-bold text-gray-900 dark:text-white group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{selectedCity ? row.name : row.city}</div>
                                                {!selectedCity && <div className="text-[10px] text-gray-400">{row.is3rdParty ? '3rd Party' : 'Self Distro'}</div>}
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-4 py-4 text-right text-xs text-gray-500 dark:text-gray-400">
                                        {row.units.kegs > 0 && <div>{row.units.kegs}x Kegs</div>}
                                        {row.units.packs > 0 && <div>{row.units.packs}x Packs</div>}
                                    </td>
                                    <td className="px-4 py-4 text-right font-medium text-gray-900 dark:text-white">{formatCurrency(row.revenue)}</td>
                                    <td className="px-4 py-4 text-right text-gray-500 dark:text-gray-400">{formatCurrency(row.cogs)}</td>
                                    <td className="px-4 py-4 text-right font-bold text-red-600 dark:text-red-400">-{formatCurrency(row.shipping)}</td>
                                    <td className={`px-4 py-4 text-right font-bold ${row.netProfit >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>{formatCurrency(row.netProfit)}</td>
                                    <td className="px-6 py-4 text-right">
                                        <div className="flex items-center justify-end">
                                            <div className="w-16 h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden mr-2">
                                                <div className={`h-full ${row.marginPct > 0.4 ? 'bg-green-500' : row.marginPct > 0.2 ? 'bg-yellow-500' : 'bg-red-500'}`} style={{ width: `${Math.max(0, Math.min(100, row.marginPct * 100))}%` }}></div>
                                            </div>
                                            <span className="text-xs font-bold text-gray-700 dark:text-gray-300">{formatPercent(row.marginPct)}</span>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default ShippingCalculator;