import React, { useState, useMemo } from 'react';
import { 
    AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, 
    PieChart, Pie, Legend, CartesianGrid 
} from 'recharts';
import { formatCurrency, formatLitres, formatDate } from '../utils';

// --- ICONS ---
const IconArrowLeft = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>;
const IconMapPin = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>;
const IconClock = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>;
const IconArchive = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>;
const IconFileText = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/><line x1="16" x2="8" y1="13" y2="13"/><line x1="16" x2="8" y1="17" y2="17"/><line x1="10" x2="8" y1="9" y2="9"/></svg>;
const IconUsers = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>;
const IconTrendingUp = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>;
const IconX = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18"/><path d="m6 6 18 18"/></svg>;
const IconEye = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>;
// NEW ARROWS
const IconChevronLeft = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6"/></svg>;
const IconChevronRight = ({className}) => <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6"/></svg>;

// Define Colors
const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#64748b'];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const CustomerDetailView = ({ 
    customerName, stats, notes, tags, contacts, 
    onBack, onEditNote, onAddTag, onRemoveTag, onSaveContact, onToggleArchive, isArchived 
}) => {
    // --- STATE ---
    const [newTagInput, setNewTagInput] = useState('');
    const [isEditingContact, setIsEditingContact] = useState(false);
    const [showAllInvoices, setShowAllInvoices] = useState(false);
    
    // NAVIGATION STATE: Storing index instead of object allows Next/Prev logic
    const [selectedInvoiceIndex, setSelectedInvoiceIndex] = useState(null); 
    
    // --- 1. DATA PROCESSING ---
    const intelligence = useMemo(() => {
        if (!stats) return null;

        // Sort: Newest First
        const custInvoices = stats.allInvoices.filter(i => i.customer === customerName).sort((a,b) => b.date - a.date);
        const custItems = stats.allItems.filter(i => i.customer === customerName);
        
        if (custInvoices.length === 0) return null;

        // Basic Stats
        const lifetimeRev = custInvoices.reduce((a,b) => a + b.subtotal, 0);
        const lifetimeLitres = custItems.reduce((a,b) => a + b.litres, 0);
        const orderCount = custInvoices.length;
        const lastOrder = custInvoices[0]; // Newest first
        const firstOrder = custInvoices[custInvoices.length - 1];
        const aov = lifetimeRev / orderCount;

        // Rhythm
        const day = 24 * 60 * 60 * 1000;
        const daysSinceLast = Math.floor((new Date().getTime() - lastOrder.date) / day);
        let avgInterval = 30;
        if (custInvoices.length > 1) {
            let totalGap = 0;
            // Iterate backwards through sorted array
            for(let i = 0; i < custInvoices.length - 1; i++) {
                totalGap += (custInvoices[i].date - custInvoices[i+1].date);
            }
            avgInterval = (totalGap / (custInvoices.length - 1)) / day;
        }

        const nextOrderDate = new Date(lastOrder.date + (avgInterval * day));
        const daysUntilDue = Math.ceil((nextOrderDate - new Date().getTime()) / day);
        
        // Status Logic
        let status = 'Healthy';
        let statusColor = 'text-green-600 bg-green-50 border-green-200';
        if (daysSinceLast > 90) { status = 'Inactive'; statusColor = 'text-red-600 bg-red-50 border-red-200'; }
        else if (daysUntilDue < -14) { status = 'Overdue'; statusColor = 'text-amber-600 bg-amber-50 border-amber-200'; }
        else if (daysUntilDue <= 0) { status = 'Due Now'; statusColor = 'text-blue-600 bg-blue-50 border-blue-200'; }

        // --- NEW SEASONALITY CHART LOGIC ---
        const currentYear = new Date().getFullYear();
        const seasonalMap = Array(12).fill(null).map((_, i) => ({ 
            name: MONTH_NAMES[i], 
            historicalTotal: 0, 
            historicalCount: 0, // Count how many years of data we have for this month
            currentYear: 0 
        }));

        custInvoices.forEach(inv => {
            const d = new Date(inv.date);
            const m = d.getMonth();
            const y = d.getFullYear();

            if (y === currentYear) {
                seasonalMap[m].currentYear += inv.subtotal;
            } else {
                seasonalMap[m].historicalTotal += inv.subtotal;
                // Simple heuristic: we treat every invoice as a data point. 
                // For a true "Average Monthly Revenue", we might want to track unique years. 
                // Let's rely on unique years for accuracy.
            }
        });

        // Calculate unique years present in data to average correctly
        const yearsInData = new Set(custInvoices.map(i => new Date(i.date).getFullYear()));
        const historicalYearsCount = Math.max(1, yearsInData.size - 1); // Exclude current year from denom

        const seasonalityChartData = seasonalMap.map(m => ({
            name: m.name,
            Average: m.historicalTotal > 0 ? (m.historicalTotal / historicalYearsCount) : 0,
            Current: m.currentYear
        }));

        // Product Mix
        const styleMap = {};
        custItems.forEach(i => { styleMap[i.style] = (styleMap[i.style] || 0) + i.litres; });
        const productMixData = Object.entries(styleMap)
            .map(([name, val]) => ({ name, value: val }))
            .sort((a,b) => b.value - a.value)
            .slice(0, 5);

        return {
            lifetimeRev, lifetimeLitres, orderCount, aov,
            lastOrderDate: lastOrder.date,
            firstOrderDate: firstOrder.date,
            avgInterval,
            daysSinceLast,
            daysUntilDue,
            nextOrderDate,
            status, statusColor,
            seasonalityChartData, // <--- New Chart Data
            productMixData,
            allOrders: custInvoices, // Already sorted Newest -> Oldest
            contact: (contacts && contacts[customerName]) ? contacts[customerName] : null
        };
    }, [customerName, stats, contacts]);

    if (!intelligence) return <div className="p-8 text-center text-gray-400">Loading customer data...</div>;

    // --- HELPER VARS ---
    const selectedInvoice = selectedInvoiceIndex !== null ? intelligence.allOrders[selectedInvoiceIndex] : null;
    
    const invoiceItems = selectedInvoice 
        ? stats.allItems.filter(i => i.invoiceId === selectedInvoice.invoiceId)
        : [];

    const ordersToShow = showAllInvoices ? intelligence.allOrders : intelligence.allOrders.slice(0, 5);
    const contactInfo = intelligence.contact;

    // --- HANDLERS ---
    const handleAddTagKey = (e) => { 
        if (e.key === 'Enter' && newTagInput.trim()) { 
            onAddTag(customerName, newTagInput); 
            setNewTagInput(''); 
        } 
    };

    // Modal Navigation Handlers
    const goToNextInvoice = () => {
        if (selectedInvoiceIndex !== null && selectedInvoiceIndex > 0) {
            setSelectedInvoiceIndex(selectedInvoiceIndex - 1); // Index decreases because sorted Newest(0) -> Oldest(N)
        }
    };
    const goToPrevInvoice = () => {
        if (selectedInvoiceIndex !== null && selectedInvoiceIndex < intelligence.allOrders.length - 1) {
            setSelectedInvoiceIndex(selectedInvoiceIndex + 1);
        }
    };

    return (
        <div className="flex flex-col h-full bg-gray-50/50">
            
            {/* HERO HEADER */}
            <div className="bg-white border-b border-gray-200 p-6 shadow-sm">
                <div className="flex justify-between items-start mb-4">
                    <div>
                        <button onClick={onBack} className="flex items-center text-xs font-bold text-gray-400 hover:text-blue-600 mb-2 uppercase tracking-wide transition-colors">
                            <IconArrowLeft className="w-4 h-4 mr-1"/> Back to List
                        </button>
                        <h1 className="text-3xl font-extrabold text-gray-900 flex items-center">
                            {customerName}
                            <span className={`ml-4 text-xs px-3 py-1 rounded-full border font-bold uppercase tracking-wider ${intelligence.statusColor}`}>
                                {intelligence.status}
                            </span>
                        </h1>
                        <div className="flex items-center gap-4 mt-2 text-sm text-gray-500">
                            <span className="flex items-center">
                                <IconMapPin className="w-4 h-4 mr-1 text-gray-400"/> 
                                {stats.topCustomers.find(c=>c.name===customerName)?.city || 'Unknown City'}
                            </span>
                            <span className="flex items-center">
                                <IconClock className="w-4 h-4 mr-1 text-gray-400"/> 
                                Customer since {new Date(intelligence.firstOrderDate).getFullYear()}
                            </span>
                        </div>
                    </div>
                    
                    <div className="flex gap-2">
                        <button onClick={onToggleArchive} className={`flex items-center px-4 py-2 text-xs font-bold rounded-lg border transition-all ${isArchived ? 'bg-blue-50 text-blue-700 border-blue-200' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'}`}>
                            <IconArchive className="w-4 h-4 mr-2"/> {isArchived ? 'Restore' : 'Archive'}
                        </button>
                        <button onClick={(e) => onEditNote(e, customerName)} className="flex items-center px-4 py-2 text-xs font-bold rounded-lg bg-yellow-50 text-yellow-700 border border-yellow-200 hover:bg-yellow-100 transition-all shadow-sm">
                            <IconFileText className="w-4 h-4 mr-2"/> Notes
                        </button>
                    </div>
                </div>

                {/* STAT CARDS */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="text-[10px] uppercase font-bold text-gray-400">Lifetime Revenue</div>
                        <div className="text-2xl font-extrabold text-gray-900">{formatCurrency(intelligence.lifetimeRev)}</div>
                        <div className="text-xs text-gray-500 font-medium">{intelligence.orderCount} total orders</div>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="text-[10px] uppercase font-bold text-gray-400">Avg Order Value</div>
                        <div className="text-2xl font-extrabold text-gray-900">{formatCurrency(intelligence.aov)}</div>
                        <div className="text-xs text-green-600 font-bold">High Value Account</div>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="text-[10px] uppercase font-bold text-gray-400">Buying Rhythm</div>
                        <div className="text-2xl font-extrabold text-gray-900">~{Math.round(intelligence.avgInterval)} Days</div>
                        <div className="text-xs text-blue-600 font-bold">Predictable</div>
                    </div>
                    <div className={`p-4 rounded-xl border-l-4 ${intelligence.daysUntilDue < 0 ? 'bg-red-50 border-red-400' : 'bg-blue-50 border-blue-400'}`}>
                        <div className={`text-[10px] uppercase font-bold ${intelligence.daysUntilDue < 0 ? 'text-red-400' : 'text-blue-400'}`}>
                            {intelligence.daysUntilDue < 0 ? 'Overdue By' : 'Next Order Due'}
                        </div>
                        <div className={`text-2xl font-extrabold ${intelligence.daysUntilDue < 0 ? 'text-red-700' : 'text-blue-700'}`}>
                            {intelligence.daysUntilDue < 0 ? `${Math.abs(intelligence.daysUntilDue)} Days` : formatDate(intelligence.nextOrderDate)}
                        </div>
                        <div className="text-xs opacity-75 font-bold">
                            {intelligence.daysUntilDue < 0 ? "Call ASAP" : "On Track"}
                        </div>
                    </div>
                </div>
            </div>

            {/* DASHBOARD CONTENT */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
                
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    {/* SEASONALITY AREA CHART (NEW) */}
                    <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                        <h3 className="text-sm font-bold text-gray-700 uppercase mb-6 flex items-center">
                            <IconTrendingUp className="w-4 h-4 mr-2 text-blue-500"/> Seasonality (Average vs Current Year)
                        </h3>
                        <div className="h-64">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={intelligence.seasonalityChartData}>
                                    <defs>
                                        <linearGradient id="colorCurrent" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.8}/>
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                                        </linearGradient>
                                        <linearGradient id="colorAvg" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#9ca3af" stopOpacity={0.2}/>
                                            <stop offset="95%" stopColor="#9ca3af" stopOpacity={0}/>
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} strokeOpacity={0.5} />
                                    <XAxis dataKey="name" tick={{fontSize:10}} />
                                    <YAxis tickFormatter={(v)=>`$${v/1000}k`} width={40} tick={{fontSize:10}}/>
                                    <Tooltip 
                                        formatter={(v) => formatCurrency(v)}
                                        contentStyle={{borderRadius:'8px', border:'none', boxShadow:'0 4px 6px -1px rgba(0,0,0,0.1)'}}
                                    />
                                    <Legend wrapperStyle={{fontSize:'12px', paddingTop:'10px'}}/>
                                    {/* Average - Background Context */}
                                    <Area type="monotone" dataKey="Average" stroke="#9ca3af" fillOpacity={1} fill="url(#colorAvg)" strokeDasharray="5 5" />
                                    {/* Current Year - Active Data */}
                                    <Area type="monotone" dataKey="Current" stroke="#3b82f6" fillOpacity={1} fill="url(#colorCurrent)" strokeWidth={2} />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>

                    {/* PRODUCT MIX */}
                    <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex flex-col">
                        <h3 className="text-sm font-bold text-gray-700 uppercase mb-4">Top Products (Volume)</h3>
                        <div className="flex-1 min-h-[200px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie 
                                        data={intelligence.productMixData} 
                                        dataKey="value" nameKey="name" 
                                        cx="50%" cy="50%" 
                                        innerRadius={60} outerRadius={80} 
                                        paddingAngle={5}
                                    >
                                        {intelligence.productMixData.map((e, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                    </Pie>
                                    <Tooltip formatter={(v) => formatLitres(v)} />
                                    <Legend layout="horizontal" verticalAlign="bottom" align="center" wrapperStyle={{fontSize:'10px'}}/>
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    
                    {/* RECENT ORDERS TABLE */}
                    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
                        <div className="p-4 border-b border-gray-50 bg-gray-50/50 flex justify-between items-center">
                            <h3 className="text-sm font-bold text-gray-700 uppercase">Order History</h3>
                            <button 
                                onClick={() => setShowAllInvoices(!showAllInvoices)}
                                className="text-xs font-bold text-blue-600 hover:text-blue-800"
                            >
                                {showAllInvoices ? 'Show Less' : `View All (${intelligence.allOrders.length})`}
                            </button>
                        </div>
                        <div className="overflow-x-auto max-h-[400px]">
                            <table className="min-w-full text-sm">
                                <thead className="bg-white text-gray-500 border-b border-gray-100 sticky top-0">
                                    <tr>
                                        <th className="px-4 py-2 text-left font-bold">Date</th>
                                        <th className="px-4 py-2 text-left font-bold">Invoice ID</th>
                                        <th className="px-4 py-2 text-right font-bold">Amount</th>
                                        <th className="px-4 py-2 text-right"></th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {ordersToShow.map((order, i) => (
                                        <tr 
                                            key={i} 
                                            className="hover:bg-blue-50 transition-colors cursor-pointer group"
                                            onClick={() => setSelectedInvoiceIndex(i)} // Using index now
                                        >
                                            <td className="px-4 py-3 text-gray-700 font-medium">{formatDate(order.date)}</td>
                                            <td className="px-4 py-3 text-xs text-gray-400 font-mono group-hover:text-blue-600">{order.invoiceId}</td>
                                            <td className="px-4 py-3 text-right font-bold text-gray-900">{formatCurrency(order.subtotal)}</td>
                                            <td className="px-4 py-3 text-right">
                                                <button className="text-gray-300 group-hover:text-blue-500">
                                                    <IconEye className="w-4 h-4"/>
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* CONTACT & TAGS */}
                    <div className="space-y-6">
                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 relative">
                            <div className="flex justify-between items-start mb-4">
                                <h3 className="text-sm font-bold text-gray-700 uppercase flex items-center">
                                    <IconUsers className="w-4 h-4 mr-2 text-blue-500"/> Primary Contact
                                </h3>
                                <button onClick={() => setIsEditingContact(true)} className="text-xs font-bold text-blue-600 hover:underline">
                                    {contactInfo ? 'Edit' : '+ Add'}
                                </button>
                            </div>
                            
                            {contactInfo ? (
                                <div className="space-y-3">
                                    <div><div className="text-xs text-gray-400 uppercase font-bold">Name</div><div className="font-bold text-gray-800">{contactInfo.name}</div></div>
                                    <div className="grid grid-cols-2 gap-4">
                                        <div><div className="text-xs text-gray-400 uppercase font-bold">Phone</div><div className="text-sm text-blue-600 font-medium hover:underline cursor-pointer">{contactInfo.phone || '-'}</div></div>
                                        <div><div className="text-xs text-gray-400 uppercase font-bold">Email</div><div className="text-sm text-blue-600 font-medium hover:underline cursor-pointer truncate">{contactInfo.email || '-'}</div></div>
                                    </div>
                                    <div><div className="text-xs text-gray-400 uppercase font-bold">Role</div><div className="text-sm text-gray-600">{contactInfo.role || 'N/A'}</div></div>
                                </div>
                            ) : (
                                <div className="text-sm text-gray-400 italic py-4">No contact info. Click 'Add' to set.</div>
                            )}
                        </div>

                        <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                            <h3 className="text-sm font-bold text-gray-700 uppercase mb-3">CRM Tags</h3>
                            <div className="flex flex-wrap gap-2">
                                {(tags[customerName] || []).map(tag => (
                                    <span key={tag} className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100">
                                        {tag} 
                                        <button onClick={() => onRemoveTag(customerName, tag)} className="ml-2 text-blue-400 hover:text-red-500">Ã—</button>
                                    </span>
                                ))}
                                <input 
                                    type="text" 
                                    placeholder="+ Tag" 
                                    className="px-2 py-1 text-xs border border-gray-200 rounded-md focus:ring-2 focus:ring-blue-500 outline-none w-20 hover:w-32 transition-all"
                                    value={newTagInput}
                                    onChange={(e) => setNewTagInput(e.target.value)}
                                    onKeyDown={handleAddTagKey}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* INVOICE DETAIL MODAL (With Navigation) */}
            {selectedInvoice && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
                        {/* Modal Header */}
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                            <div className="flex items-center gap-4">
                                <button 
                                    onClick={goToPrevInvoice}
                                    disabled={selectedInvoiceIndex >= intelligence.allOrders.length - 1}
                                    className="p-1 rounded hover:bg-white hover:shadow disabled:opacity-30 disabled:hover:shadow-none transition-all"
                                >
                                    <IconChevronLeft className="w-6 h-6 text-gray-600"/>
                                </button>

                                <div>
                                    <h3 className="text-lg font-bold text-gray-800">Invoice Details</h3>
                                    <div className="text-xs text-gray-500 font-mono flex items-center gap-2">
                                        <span>{selectedInvoice.invoiceId}</span>
                                        <span className="text-gray-300">|</span>
                                        <span>{formatDate(selectedInvoice.date)}</span>
                                    </div>
                                </div>

                                <button 
                                    onClick={goToNextInvoice}
                                    disabled={selectedInvoiceIndex <= 0}
                                    className="p-1 rounded hover:bg-white hover:shadow disabled:opacity-30 disabled:hover:shadow-none transition-all"
                                >
                                    <IconChevronRight className="w-6 h-6 text-gray-600"/>
                                </button>
                            </div>
                            
                            <button onClick={() => setSelectedInvoiceIndex(null)} className="text-gray-400 hover:text-gray-600 transition-colors p-2">
                                <IconX className="w-6 h-6"/>
                            </button>
                        </div>

                        {/* Modal Content */}
                        <div className="flex-1 overflow-y-auto p-6">
                            <table className="min-w-full text-sm">
                                <thead className="bg-gray-50 text-gray-500 text-xs uppercase font-bold">
                                    <tr>
                                        <th className="px-4 py-3 text-left rounded-l-lg">Product / Style</th>
                                        <th className="px-4 py-3 text-left">Format</th>
                                        <th className="px-4 py-3 text-right">Qty</th>
                                        <th className="px-4 py-3 text-right rounded-r-lg">Volume</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-50">
                                    {invoiceItems.map((item, idx) => (
                                        <tr key={idx} className="hover:bg-gray-50">
                                            <td className="px-4 py-3 font-bold text-gray-800">{item.style}</td>
                                            <td className="px-4 py-3 text-gray-600">{item.size}</td>
                                            <td className="px-4 py-3 text-right font-mono text-gray-700">{item.quantity}</td>
                                            <td className="px-4 py-3 text-right font-bold text-blue-600">{formatLitres(item.litres)}</td>
                                        </tr>
                                    ))}
                                    {invoiceItems.length === 0 && (
                                        <tr><td colSpan="4" className="text-center py-8 text-gray-400 italic">No line item details available for this invoice.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-6 bg-gray-50 border-t border-gray-100 flex justify-end">
                            <div className="text-right">
                                <div className="text-xs text-gray-500 uppercase font-bold mb-1">Total Invoice Amount</div>
                                <div className="text-2xl font-extrabold text-gray-900">{formatCurrency(selectedInvoice.subtotal)}</div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* CONTACT EDITOR MODAL */}
            {isEditingContact && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <ContactEditor 
                        initial={contactInfo || {}} 
                        onSave={(data) => { onSaveContact(customerName, data); setIsEditingContact(false); }}
                        onCancel={() => setIsEditingContact(false)}
                    />
                </div>
            )}
        </div>
    );
};

const ContactEditor = ({ initial, onSave, onCancel }) => {
    const [form, setForm] = useState({ name: initial.name||'', phone: initial.phone||'', email: initial.email||'', role: initial.role||'' });
    return (
        <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm overflow-hidden p-6 space-y-4">
            <h3 className="font-bold text-gray-800 text-lg">Edit Contact Info</h3>
            <div className="space-y-3">
                <input placeholder="Name" className="w-full border p-2 rounded text-sm" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} />
                <input placeholder="Phone" className="w-full border p-2 rounded text-sm" value={form.phone} onChange={e=>setForm({...form, phone:e.target.value})} />
                <input placeholder="Email" className="w-full border p-2 rounded text-sm" value={form.email} onChange={e=>setForm({...form, email:e.target.value})} />
                <input placeholder="Role / Title" className="w-full border p-2 rounded text-sm" value={form.role} onChange={e=>setForm({...form, role:e.target.value})} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
                <button onClick={onCancel} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded">Cancel</button>
                <button onClick={() => onSave(form)} className="px-4 py-2 text-sm bg-blue-600 text-white font-bold rounded hover:bg-blue-700">Save</button>
            </div>
        </div>
    );
};

export default CustomerDetailView;