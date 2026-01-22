import React, { useState, useMemo, useEffect, useCallback } from 'react';
import Papa from 'papaparse';
import * as Icons from './components/Icons';
import { REQUIRED_FIELDS, MONTHS } from './constants';
import { normalizeCustomerName } from './utils';
import { usePersistence } from './hooks/usePersistence';
import { parseRowsToEntities, generateStats } from './dataLogic'; 

// Components
import SettingsModal from './components/SettingsModal';
import MapView from './components/MapView';
import CustomerList from './components/CustomerList';
import CustomerDetailView from './components/CustomerDetailView';
import OverviewStatsCards from './components/OverviewStatsCards';
import ProductTrends from './components/ProductTrends';
import ProductionPulse from './components/ProductionPulse';
import ShippingCalculator from './components/ShippingCalculator';
import CityAnalysis from './components/CityAnalysis';
import GrowthStrategy from './components/GrowthStrategy';
import TastingRoomAnalysis from './components/TastingRoomAnalysis';
import MergeModal from './components/MergeModal';

// --- 1. TASTING ROOM PARSER (TouchBistro) ---
const parseTouchBistro = (file, rows, resolveStyle) => {
    const dateMatch = file.name.match(/(\d{4})-(\d{2})-(\d{2})/);
    let year, month;
    if (dateMatch) {
        year = parseInt(dateMatch[1]);
        month = parseInt(dateMatch[2]) - 1; 
    } else {
        const now = new Date();
        year = now.getFullYear();
        month = now.getMonth();
    }

    const reportId = `TB-Report-${year}-${month}`; 
    const keys = Object.keys(rows[0]);
    const findKey = (search) => keys.find(k => k.toLowerCase().includes(search.toLowerCase()));

    const colItem = findKey('Menu Item');
    const colCat = findKey('Sales Category');
    const colQty = findKey('Item Quantity') || findKey('Qty'); 
    const colNet = findKey('Net Sales');

    if (!colItem || !colNet) return [];

    return rows.map(row => {
        const rawProduct = row[colItem];
        if (!rawProduct || rawProduct === 'Total') return null;

        const cleanNum = (val) => parseFloat((val || '0').toString().replace(/,/g, '')) || 0;
        const quantity = cleanNum(row[colQty]);
        const revenue = cleanNum(row[colNet]);

        let litres = 0;
        const p = rawProduct.toLowerCase();
        if (p.includes('1.89l') || p.includes('growler')) litres = 1.89 * quantity;
        else if (p.includes('946ml') || p.includes('howler') || p.includes('squealer')) litres = 0.946 * quantity;
        else if (p.includes('20oz')) litres = 0.591 * quantity;
        else if (p.includes('16oz') || p.includes('473ml') || p.includes('tall can')) litres = 0.473 * quantity;
        else if (p.includes('12oz') || p.includes('355ml')) litres = 0.355 * quantity;
        else if (p.includes('3l')) litres = 3.0 * quantity;
        else if (row[colCat] === 'Alcohol' && !p.includes('flight') && !p.includes('taster')) litres = 0.473 * quantity;

        let cleanName = rawProduct
            .replace(/1\.89L|Growler Fill|Howler Fill|20oz|16oz|12oz|4-Pack|6-Pack/gi, '')
            .replace(/\s+/g, ' ')
            .trim();
        
        const style = resolveStyle ? resolveStyle(cleanName) : cleanName;

        return {
            reportId,
            year,
            month,
            dateObj: new Date(year, month, 1),
            product: rawProduct,
            style,
            category: row[colCat] || 'Unknown',
            quantity,
            revenue,
            litres,
            isTastingRoom: true
        };
    }).filter(Boolean);
};

// --- 2. WIDE FORMAT WHOLESALE PARSER ---
const parseWideSalesFile = (rows, resolveStyle) => {
    const keys = Object.keys(rows[0]);
    const findCol = (name) => keys.find(k => k.trim().toLowerCase() === name.toLowerCase());
    
    const colDate = findCol('Date');
    const colInvoice = findCol('Invoice');
    const colCustomer = findCol('Customer');
    const colTotal = findCol('Subtotal') || findCol('Invoice Total');
    const colCity = findCol('City');
    const colRep = findCol('Sales Representative');
    const colWarehouse = findCol('Warehouse');

    if (!colInvoice) return { items: [], invoices: [] };

    const ignore = new Set(['date','warehouse','brand','invoice','sales representative','customer','license number','reference id','address1','address2','city','state','country','postal code','account type','subtotal','discount','government deposit','credit','shipping','adjustment','invoice total','bc pst','gst','payment method','payments','payment status','payment date','payment comment','cases','litres','invoice comment']);
    
    const productCols = keys.filter(k => {
        const lower = k.toLowerCase().trim();
        return !ignore.has(lower) && k.includes(' - ');
    });

    const items = [];
    const invoices = [];

    rows.forEach(row => {
        const invId = row[colInvoice];
        if (!invId) return;

        // FILTER: Warehouse MUST be Cold Storage
        const warehouseVal = row[colWarehouse] || "";
        if (!warehouseVal.toUpperCase().includes("COLD STORAGE")) return;

        // FILTER: Customer cannot be MOS
        const custName = row[colCustomer] || "";
        if (custName.toUpperCase().includes("WTB - MOS")) return;

        const dateVal = row[colDate];
        const dateObj = new Date(dateVal);
        if (isNaN(dateObj.getTime())) return;

        const inv = {
            invoiceId: String(invId).trim(),
            date: dateObj.getTime(),
            year: dateObj.getFullYear(),
            month: dateObj.getMonth(),
            customer: normalizeCustomerName(custName),
            subtotal: parseFloat((row[colTotal] || '0').toString().replace(/,/g, '')) || 0,
            city: row[colCity] || 'Unknown',
            rep: row[colRep] || 'House'
        };
        invoices.push(inv);

        productCols.forEach(col => {
            const valStr = (row[col] || '0').toString().replace(/,/g, '');
            const qty = parseFloat(valStr);
            
            if (qty > 0) {
                const parts = col.split(' - ');
                const styleRaw = parts[0].trim();
                const sizeRaw = parts.slice(1).join(' - ').trim();
                
                let litres = 0;
                const s = sizeRaw.toLowerCase();
                
                if (s.includes('30l')) litres = qty * 30;
                else if (s.includes('50l')) litres = qty * 50;
                else if (s.includes('20l')) litres = qty * 20;
                else if (s.includes('4-pack') && s.includes('473')) litres = qty * 4 * 0.473;
                else if (s.includes('4-pack') && s.includes('355')) litres = qty * 4 * 0.355;
                else if (s.includes('6-pack') && s.includes('473')) litres = qty * 6 * 0.473;
                else if (s.includes('6-pack') && s.includes('355')) litres = qty * 6 * 0.355;
                else if (s.includes('flat')) litres = qty * 24 * 0.473;

                items.push({
                    invoiceId: inv.invoiceId,
                    date: inv.date,
                    year: inv.year,
                    month: inv.month,
                    customer: inv.customer,
                    city: inv.city,
                    product: col,
                    style: resolveStyle ? resolveStyle(styleRaw) : styleRaw,
                    size: sizeRaw,
                    quantity: qty,
                    litres: litres,
                    rep: inv.rep,
                    isTastingRoom: false
                });
            }
        });
    });
    
    return { items, invoices };
};

export default function App() {
    const [processedData, setProcessedData, isDataLoaded] = usePersistence('whitetooth_master_data', null);    
    const [csvHeaders, setCsvHeaders] = useState([]);   
    const [savedColumnMapping, setSavedColumnMapping] = usePersistence('whitetooth_col_map', {});
    const [columnMapping, setColumnMapping] = useState({}); 
    const [showColumnMapper, setShowColumnMapper] = useState(false);
    const [pendingData, setPendingData] = useState([]);
    const [isLoading, setIsLoading] = useState(false);
    const [activeTab, setActiveTab] = useState('overview');
    const [growthTarget, setGrowthTarget] = useState(0.20); 
    const [includeTR, setIncludeTR] = useState(false);
    
    // Global State
    const [selectedRep, setSelectedRep] = useState('All');
    const [contacts, setContacts] = useState({});
    const [notes, setNotes] = useState({});
    const [tags, setTags] = useState({});
    const [archivedCustomers, setArchivedCustomers] = useState(new Set());
    const [aliasMap, setAliasMap] = useState({});
    const [routeList, setRouteList] = useState([]);
    const [dismissedAlerts, setDismissedAlerts] = useState(new Set());

    // --- AUTOMATIC DATA CLEANER (RUNS ON LOAD) ---
    useEffect(() => {
        if (processedData && processedData.allInvoices) {
            const hasBadData = processedData.allInvoices.some(inv => inv.customer.toUpperCase().includes("WTB - MOS"));
            
            if (hasBadData) {
                console.log("Cleaning up WTB - MOS data from storage...");
                const cleanInvoices = processedData.allInvoices.filter(inv => !inv.customer.toUpperCase().includes("WTB - MOS"));
                const cleanItems = processedData.allItems.filter(i => !i.customer.toUpperCase().includes("WTB - MOS"));
                
                // Re-save clean data
                const newStats = generateStats(cleanItems, cleanInvoices, 'All'); // Regenerate stats structure
                setProcessedData(newStats);
            }
        }
    }, [processedData, setProcessedData]);

    // --- HIDDEN PRODUCTS ---
    const [hiddenProducts, setHiddenProducts] = useState(() => {
        const saved = localStorage.getItem('whitetooth_hidden_products');
        return saved ? JSON.parse(saved) : [];
    });
    useEffect(() => localStorage.setItem('whitetooth_hidden_products', JSON.stringify(hiddenProducts)), [hiddenProducts]);
    const toggleHiddenProduct = (name) => setHiddenProducts(p => p.includes(name) ? p.filter(x=>x!==name) : [...p, name]);

    // --- ALIASES ---
    const [styleAliases, setStyleAliases] = useState(() => {
        const saved = localStorage.getItem('whitetooth_global_aliases');
        return saved ? JSON.parse(saved) : {};
    });
    useEffect(() => localStorage.setItem('whitetooth_global_aliases', JSON.stringify(styleAliases)), [styleAliases]);
    const resolveStyle = useCallback((name) => {
        if (!name) return "Unknown";
        const trimmed = name.trim();
        return styleAliases[trimmed] || trimmed;
    }, [styleAliases]);

    const [showStyleMerge, setShowStyleMerge] = useState(false);
    const [showMergeModal, setShowMergeModal] = useState(false); 
    const [editingNoteCustomer, setEditingNoteCustomer] = useState(null);
    const [tempNote, setTempNote] = useState('');
    const [customerSearchTerm, setCustomerSearchTerm] = useState('');
    const [selectedCustomer, setSelectedCustomer] = useState(null);

    // --- THEME ---
    const [showSettings, setShowSettings] = useState(false);
    const [isDarkMode, setIsDarkMode] = useState(false);
    const [textSize, setTextSize] = useState(16);
    useEffect(() => { if (isDarkMode) document.documentElement.classList.add('dark'); else document.documentElement.classList.remove('dark'); }, [isDarkMode]);
    useEffect(() => { document.documentElement.style.fontSize = `${textSize}px`; }, [textSize]);

    // --- LOAD DATA ---
    useEffect(() => {
        const load = (key, setter, isJson = true) => {
            const val = localStorage.getItem(key);
            if (val) setter(isJson ? JSON.parse(val) : val);
        };
        load('whitetooth_contacts', setContacts);
        load('whitetooth_customer_notes', setNotes);
        load('whitetooth_crm_tags', setTags);
        load('whitetooth_aliases', setAliasMap);
        const archive = localStorage.getItem('whitetooth_archived_customers');
        if (archive) setArchivedCustomers(new Set(JSON.parse(archive)));
        const alerts = localStorage.getItem('whitetooth_dismissed_alerts');
        if (alerts) setDismissedAlerts(new Set(JSON.parse(alerts)));
    }, []);

    // --- ACTIONS ---
    const handleSaveContact = (customerName, contactData) => {
        const newContacts = { ...contacts, [customerName]: contactData };
        setContacts(newContacts);
        localStorage.setItem('whitetooth_contacts', JSON.stringify(newContacts));
    };
    const handleAddTag = (customer, tag) => {
        const cleanTag = tag.trim().toUpperCase();
        const currentTags = tags[customer] || [];
        if (!currentTags.includes(cleanTag)) {
            const newTags = { ...tags, [customer]: [...currentTags, cleanTag] };
            setTags(newTags);
            localStorage.setItem('whitetooth_crm_tags', JSON.stringify(newTags));
        }
    };
    const handleRemoveTag = (customer, tag) => {
        const currentTags = tags[customer] || [];
        const newTags = { ...tags, [customer]: currentTags.filter(t => t !== tag) };
        setTags(newTags);
        localStorage.setItem('whitetooth_crm_tags', JSON.stringify(newTags));
    };
    const handleToggleArchive = (customerName) => {
        const newSet = new Set(archivedCustomers);
        if (newSet.has(customerName)) newSet.delete(customerName);
        else newSet.add(customerName);
        setArchivedCustomers(newSet);
        localStorage.setItem('whitetooth_archived_customers', JSON.stringify([...newSet]));
    };
    const saveNote = () => { 
        const updatedNotes = { ...notes, [editingNoteCustomer]: tempNote }; 
        setNotes(updatedNotes); 
        localStorage.setItem('whitetooth_customer_notes', JSON.stringify(updatedNotes)); 
        setEditingNoteCustomer(null); 
    };

    // --- TASTING ROOM ---
    const [tastingRoomData, setTastingRoomData] = usePersistence('whitetooth_tr_data', []);
    const handleDeleteReport = (reportId) => {
        if (window.confirm(`Are you sure you want to remove the data for ${reportId}?`)) {
            const newData = tastingRoomData.filter(item => item.reportId !== reportId);
            setTastingRoomData(newData);
        }
    };

    // --- MERGE & SAVE LOGIC ---
    const mergeAndSave = (newItems, newInvoices) => {
        let finalItems = newItems;
        let finalInvoices = newInvoices;

        if (processedData && processedData.allItems && processedData.allInvoices) {
            const newInvoiceIds = new Set(newInvoices.map(i => i.invoiceId));
            
            // Clean old data: Remove matching IDs AND any lingering MOS entries
            const oldInvoicesKept = processedData.allInvoices.filter(inv => 
                !newInvoiceIds.has(inv.invoiceId) && !inv.customer.toUpperCase().includes("WTB - MOS")
            );
            const oldItemsKept = processedData.allItems.filter(i => 
                !newInvoiceIds.has(i.invoiceId) && !i.customer.toUpperCase().includes("WTB - MOS")
            );

            finalInvoices = [...oldInvoicesKept, ...newInvoices];
            finalItems = [...oldItemsKept, ...newItems];
        }

        const stats = generateStats(finalItems, finalInvoices, selectedRep);
        setProcessedData(stats);              
        setSavedColumnMapping(columnMapping); 
        setIsLoading(false);
        alert(`Success! Merged ${newInvoices.length} invoices (Cleaned MOS duplicates).`);
    };

    // --- FILE UPLOAD HANDLER ---
    const handleAppendFile = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setIsLoading(true);

        Papa.parse(file, {
            skipEmptyLines: true,
            header: true,
            complete: (results) => {
                const rows = results.data;
                if (!rows || rows.length === 0) { setIsLoading(false); return; }

                const headers = Object.keys(rows[0]).map(h => h.toLowerCase().trim());

                // 1. TASTING ROOM
                if (headers.some(h => h.includes('menu item')) && headers.some(h => h.includes('sales'))) {
                    const newTRItems = parseTouchBistro(file, rows, resolveStyle);
                    if (newTRItems.length === 0) { alert("Invalid TR File."); setIsLoading(false); return; }
                    const reportId = newTRItems[0].reportId;
                    const cleanState = tastingRoomData.filter(item => item.reportId !== reportId);
                    setTastingRoomData([...cleanState, ...newTRItems]);
                    setIsLoading(false);
                    alert(`Imported ${newTRItems.length} TR records.`);
                    e.target.value = ''; 
                    return;
                }

                // 2. WIDE WHOLESALE FORMAT
                const hasInvoice = headers.includes('invoice');
                const hasWide = headers.includes('account type') || headers.includes('license number');
                
                if (hasInvoice && hasWide) {
                    const { items, invoices } = parseWideSalesFile(rows, resolveStyle);
                    if (items.length === 0) { 
                        alert("Detected Wide Format but found 0 valid items. Check for 'WTB - Cold Storage' rows."); 
                        setIsLoading(false); 
                        return; 
                    }
                    mergeAndSave(items, invoices);
                    e.target.value = '';
                    return;
                }

                // 3. STANDARD WHOLESALE
                processFiles([file]); 
            }
        });
    };

    const processFiles = (files) => {
        if (!files || files.length === 0) return;
        setIsLoading(true);
        Papa.parse(files[0], {
            skipEmptyLines: true,
            complete: (results) => {
                let rows = results.data;
                if (!rows || rows.length === 0) { setIsLoading(false); return; }
                
                let headerRowIndex = -1;
                for (let i = 0; i < Math.min(rows.length, 20); i++) {
                    const rowStr = JSON.stringify(rows[i]).toLowerCase();
                    if (rowStr.includes('date') && (rowStr.includes('customer') || rowStr.includes('client'))) {
                        headerRowIndex = i; break;
                    }
                }

                if (headerRowIndex > -1) {
                    const headers = rows[headerRowIndex];
                    const cleanRows = [];
                    for (let i = headerRowIndex + 1; i < rows.length; i++) {
                        const row = {};
                        headers.forEach((h, index) => { if (h) row[h] = rows[i][index]; });
                        cleanRows.push(row);
                    }
                    rows = cleanRows;
                    setCsvHeaders(headers);
                } else { setCsvHeaders(Object.keys(rows[0])); }

                setPendingData(rows);
                
                const initialMap = { ...savedColumnMapping }; 
                const headersLower = (csvHeaders.length ? csvHeaders : Object.keys(rows[0])).map(h => h.toLowerCase());
                if (Object.keys(initialMap).length === 0 || !headersLower.includes(initialMap['date']?.toLowerCase())) {
                    REQUIRED_FIELDS.forEach(field => {
                        const match = field.autoMatch.find(m => headersLower.includes(m.toLowerCase()));
                        if (match) {
                            const originalHeader = (csvHeaders.length ? csvHeaders : Object.keys(rows[0]))[headersLower.indexOf(match)];
                            initialMap[field.key] = originalHeader;
                        } else { initialMap[field.key] = ''; }
                    });
                }
                setColumnMapping(initialMap);
                setShowColumnMapper(true);
                setIsLoading(false);
            }
        });
    };

    const runStandardAnalysis = () => {
        setIsLoading(true);
        setTimeout(() => {
            const { items, invoices } = parseRowsToEntities(pendingData, columnMapping, aliasMap);
            mergeAndSave(items, invoices);
            setShowColumnMapper(false);
        }, 100);
    };

    // --- COMBINED STATS ---
    const stats = useMemo(() => {
        if (!processedData) return null;

        // FINAL SAFETY FILTER: Remove MOS from display even if in storage
        let finalItems = (processedData.allItems || []).filter(i => !i.customer.toUpperCase().includes("WTB - MOS"));
        let finalInvoices = (processedData.allInvoices || []).filter(i => !i.customer.toUpperCase().includes("WTB - MOS"));

        if (includeTR && tastingRoomData.length > 0) {
            const trMonthlyRevenue = {};
            tastingRoomData.forEach(d => {
                const key = `${d.year}-${d.month}`;
                trMonthlyRevenue[key] = (trMonthlyRevenue[key] || 0) + d.revenue;
            });

            const trItemsAsWholesale = tastingRoomData
                .filter(d => d.litres > 0) 
                .map(d => ({
                    year: d.year,
                    month: d.month,
                    date: d.dateObj ? new Date(d.dateObj).getTime() : new Date(d.year, d.month, 1).getTime(),
                    city: 'Golden',
                    customer: 'Tasting Room',
                    product: d.product,
                    style: resolveStyle(d.style), 
                    size: 'Unit',
                    quantity: d.quantity,
                    litres: d.litres,
                    rep: 'House',
                    invoiceId: `TR-INV-${d.year}-${d.month}`,
                    isTastingRoom: true 
                }));

            const trInvoices = Object.entries(trMonthlyRevenue).map(([key, revenue]) => {
                const [y, m] = key.split('-');
                return {
                    year: parseInt(y),
                    month: parseInt(m),
                    date: new Date(parseInt(y), parseInt(m), 1).getTime(),
                    city: 'Golden',
                    address: 'Tasting Room',
                    customer: 'Tasting Room',
                    subtotal: revenue,
                    invoiceId: `TR-INV-${key}`, 
                    rep: 'House'
                };
            });

            finalItems = [...finalItems, ...trItemsAsWholesale];
            finalInvoices = [...finalInvoices, ...trInvoices];
        }
        
        if (selectedRep === 'All') {
            return generateStats(finalItems, finalInvoices, 'All');
        } else {
            return generateStats(finalItems, finalInvoices, selectedRep);
        }
    }, [processedData, tastingRoomData, selectedRep, includeTR, resolveStyle]);

    // --- ALERTS ---
    const alerts = useMemo(() => {
        if (!stats) return [];
        const list = [];
        const day = 24 * 60 * 60 * 1000;
        const now = stats.maxDate;
        const isSeasonal = (name) => /golf|ski|resort|lodge|campground/i.test(name);

        stats.topCustomers.forEach(c => {
            if (archivedCustomers.has(c.name)) return;
            if (c.orderCount > 2 && c.avgInterval > 0 && !isSeasonal(c.name)) {
                const daysSince = (now - c.lastOrder) / day;
                const riskThreshold = Math.max(c.avgInterval * 2.5, 21);
                if (daysSince > riskThreshold && daysSince < 120) { 
                    list.push({ type: 'warning', text: `Risk: ${c.name}`, sub: `Overdue by ${Math.round(daysSince - c.avgInterval)} days.`, cust: c.name, id: `churn-${c.name}` });
                }
            }
            if (c.prevClass === 'A' && c.paretoClass === 'C') {
                 list.push({ type: 'danger', text: `Dropoff: ${c.name}`, sub: `Was Top Tier, now Bottom.`, cust: c.name, id: `drift-${c.name}` });
            }
        });
        return list.filter(a => !dismissedAlerts.has(a.id)).slice(0, 6);
    }, [stats, archivedCustomers, dismissedAlerts]);

    // --- FORECAST ---
    const forecastData = useMemo(() => {
        if (!stats || !stats.years || stats.years.length === 0) return null;
        const history = stats.trendChartData || [];
        if (history.length < 6) return null; 

        const recentMonths = history.slice(-3);
        let velocitySum = 0;
        recentMonths.forEach(d => {
            const idx = stats.seasonalityIndices[d.month] || 1.0;
            velocitySum += (d.revenue / (idx === 0 ? 1.0 : idx));
        });
        const baseRunRate = velocitySum / 3;

        const lastItem = history[history.length - 1];
        const projection = [];
        let running = 0;

        for (let i = 1; i <= 12; i++) {
            const nextMonthIdx = (lastItem.month + i) % 12;
            const nextYear = lastItem.month + i > 11 ? lastItem.year + 1 : lastItem.year;
            const seasonalFactor = stats.seasonalityIndices[nextMonthIdx] || 1.0;
            const growthMultiplier = 1 + growthTarget;
            const predicted = baseRunRate * seasonalFactor * growthMultiplier;
            running += predicted;
            const prev = history.find(d => d.month === nextMonthIdx && d.year === nextYear - 1);
            projection.push({
                year: nextYear,
                monthName: MONTHS[nextMonthIdx],
                projectedRevenue: predicted,
                prevYearRevenue: prev ? prev.revenue : 0,
                cumulativeRevenue: running
            });
        }
        return { combinedData: [...history.slice(-12).map(d => ({...d, historicalRev: d.revenue})), ...projection], projection };
    }, [stats, growthTarget]);

    // --- CONTACT IMPORTER ---
    const processContactsFile = (e) => {
        const files = Array.from(e.target.files);
        if (files.length === 0) return;
        let processedCount = 0;
        const newContacts = { ...contacts };
        files.forEach(file => {
            Papa.parse(file, {
                skipEmptyLines: true,
                complete: (results) => {
                    const rows = results.data;
                    if (!rows || rows.length === 0) { processedCount++; return; }
                    let headerIdx = 0;
                    for(let i=0; i < Math.min(rows.length, 20); i++) {
                        const rowStr = JSON.stringify(rows[i]).toLowerCase();
                        if ((rowStr.includes('customer') || rowStr.includes('establishment')) && (rowStr.includes('phone') || rowStr.includes('email'))) { headerIdx = i; break; }
                    }
                    const headers = rows[headerIdx].map(h => (h||'').toString().toLowerCase().trim());
                    const colMap = {
                        name: headers.findIndex(h => h.includes('customer') || h.includes('establishment') || h.includes('client')),
                        contact: headers.findIndex(h => h.includes('contact') || h === 'name' || h.includes('manager')),
                        email: headers.findIndex(h => h.includes('email') || h.includes('e-mail')),
                        phone: headers.findIndex(h => h.includes('phone') || h.includes('mobile')),
                        role: headers.findIndex(h => h.includes('role') || h.includes('title'))
                    };
                    for(let i = headerIdx + 1; i < rows.length; i++) {
                        const row = rows[i];
                        if (colMap.name === -1 || !row[colMap.name]) continue;
                        const rawName = row[colMap.name];
                        if (rawName.includes('Total')) continue; 
                        const custName = normalizeCustomerName(rawName);
                        if (!newContacts[custName]) newContacts[custName] = { name: '', role: '', email: '', phone: '' };
                        const c = newContacts[custName];
                        if (colMap.contact > -1 && row[colMap.contact]) c.name = row[colMap.contact];
                        if (colMap.email > -1 && row[colMap.email]) c.email = row[colMap.email];
                        if (colMap.phone > -1 && row[colMap.phone]) c.phone = row[colMap.phone];
                        if (colMap.role > -1 && row[colMap.role]) c.role = row[colMap.role];
                    }
                    processedCount++;
                    if (processedCount === files.length) {
                        setContacts(newContacts);
                        localStorage.setItem('whitetooth_contacts', JSON.stringify(newContacts));
                        alert(`Contacts updated for ${Object.keys(newContacts).length} customers.`);
                    }
                }
            });
        });
    };

    if (!stats) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50 p-4">
                 {/* COLUMN MAPPER MODAL (STANDARD ONLY) */}
                 {showColumnMapper && (
                    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6">
                            <h2 className="text-xl font-bold mb-4">Map Columns</h2>
                            <div className="space-y-3 max-h-96 overflow-y-auto">
                                {REQUIRED_FIELDS.map(f => (
                                    <div key={f.key} className="flex justify-between items-center">
                                        <span className="text-sm font-medium">{f.label}</span>
                                        <select 
                                            value={columnMapping[f.key] || ''} 
                                            onChange={e => setColumnMapping({...columnMapping, [f.key]: e.target.value})}
                                            className="border rounded p-1 text-sm w-48"
                                        >
                                            <option value="">Select...</option>
                                            {csvHeaders.map(h => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                ))}
                            </div>
                            <button onClick={runStandardAnalysis} className="w-full mt-6 bg-blue-600 text-white py-2 rounded font-bold">
                                {isLoading ? 'Processing...' : 'Process Data'}
                            </button>
                        </div>
                    </div>
                )}

                <div className="bg-white p-8 rounded-2xl shadow-xl text-center max-w-md w-full">
                    <div className="bg-blue-50 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4">
                        <Icons.Upload className="w-8 h-8 text-blue-600"/>
                    </div>
                    <h1 className="text-2xl font-bold text-gray-800 mb-2">Whitetooth Sales Tool</h1>
                    <p className="text-gray-500 mb-6">Upload your CSV to begin</p>
                    <label className="block w-full border-2 border-dashed border-gray-300 rounded-xl p-8 cursor-pointer hover:bg-gray-50 hover:border-blue-400 transition-all">
                        <input type="file" multiple accept=".csv" className="hidden" onChange={(e) => handleAppendFile(e)} />
                        <span className="text-sm font-bold text-gray-600">Click to Select File</span>
                    </label>
                </div>
            </div>
        );
    }

    return (
<div className="min-h-screen bg-gray-50 flex flex-col dark:bg-gray-900 transition-colors duration-300">            {/* HEADER */}
            <header className="bg-white border-b sticky top-0 z-30 shadow-sm">
                <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                        <div className="bg-blue-600 text-white p-2 rounded-lg shadow-sm">
                            <Icons.TrendingUp className="w-6 h-6" />
                        </div>
                        <h1 className="text-xl font-bold text-gray-900 hidden md:block">Whitetooth Sales Dashboard</h1>
                    </div>

                    <div className="flex items-center space-x-2">
                        {isDataLoaded && processedData && (
                            <span className="hidden md:inline-block text-[10px] uppercase font-extrabold text-green-600 bg-green-50 px-2 py-1 rounded border border-green-200 mr-2 animate-pulse">
                                ● Auto-Saved
                            </span>
                        )}
                        
                        {stats.reps && stats.reps.length > 1 && (
                            <div className="hidden md:flex items-center bg-gray-50 px-3 py-1.5 rounded-md border border-gray-200 mr-2">
                                <Icons.Users className="w-4 h-4 text-gray-500 mr-2"/>
                                <select 
                                    value={selectedRep} 
                                    onChange={(e) => setSelectedRep(e.target.value)} 
                                    className="bg-transparent text-sm font-bold text-gray-700 outline-none cursor-pointer border-none focus:ring-0 py-0 pl-0 pr-6"
                                >
                                    {stats.reps.map(r => <option key={r} value={r}>{r}</option>)}
                                </select>
                            </div>
                        )}

                        <button 
                            onClick={() => setShowSettings(true)}
                            className="p-2 bg-white border border-gray-300 rounded-md hover:bg-gray-50 text-gray-600 transition-all shadow-sm dark:bg-gray-800 dark:border-gray-700 dark:text-gray-300"
                            title="Display Settings"
                        >
                            <Icons.Settings className="w-4 h-4" />
                        </button>
                        <button onClick={() => setProcessedData(null)} className="flex items-center justify-center px-3 py-1.5 bg-white border border-gray-300 rounded-md hover:bg-red-50 text-red-600 transition-all shadow-sm font-bold text-sm">
                            Reset
                        </button>
                        <button
    onClick={() => setIncludeTR(!includeTR)}
    className={`px-3 py-1.5 text-xs font-bold rounded-md border transition-all mr-2 flex items-center ${
        includeTR 
        ? 'bg-purple-600 text-white border-purple-600' 
        : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'
    }`}
>
    {includeTR ? <Icons.Check className="w-3 h-3 mr-1"/> : null}
    {includeTR ? 'TR Data ON' : 'Include TR Data'}
</button>
                    </div>
                </div>
            </header>

            {/* NAV */}
            <div className="flex space-x-1.5 p-2 bg-white rounded-xl shadow-lg border border-gray-200 overflow-x-auto whitespace-nowrap mb-4 mx-4 mt-4">
                {[
                    { id: 'overview', label: 'Overview', icon: Icons.TrendingUp },
                    { id: 'customers', label: 'Customers', icon: Icons.Users },
                    { id: 'cities', label: 'Cities', icon: Icons.MapPin },
                    { id: 'trends', label: 'Products', icon: Icons.Beer },
                    { id: 'cannibalization', label: 'Growth Strategy', icon: Icons.GitCompare },
                    { id: 'production', label: 'Production', icon: Icons.Package },
                    { id: 'shipping', label: 'Logistics', icon: Icons.Package },
                    { id: 'map', label: 'Map', icon: Icons.MapIcon },
                    { id: 'tastingroom', label: 'Tasting Room', icon: Icons.Beer },
                ].map(tab => (
                    <button 
                        key={tab.id} 
                        onClick={() => setActiveTab(tab.id)}
                        className={`flex items-center space-x-2 px-4 py-2 text-sm font-medium rounded-lg transition-colors duration-200 ${activeTab === tab.id ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
                    >
                        <tab.icon className="w-4 h-4" /> <span>{tab.label}</span>
                    </button>
                ))}
            </div>

            {/* MAIN CONTENT */}
            <main className="flex-1 px-4 pb-8 overflow-hidden">
                {activeTab === 'overview' && (
                    <OverviewStatsCards 
                        stats={stats} 
                        targetPct={growthTarget} 
                        setTargetPct={setGrowthTarget} 
                        alerts={alerts}
                        forecastData={forecastData}
                        dismissAlert={(id) => {
                            const newSet = new Set(dismissedAlerts);
                            newSet.add(id);
                            setDismissedAlerts(newSet);
                            localStorage.setItem('whitetooth_dismissed_alerts', JSON.stringify([...newSet]));
                        }}
                        onAlertClick={(name) => {
                            setCustomerSearchTerm(name);
                            setActiveTab('customers');
                        }}
                    />
                )}
{activeTab === 'tastingroom' && (
    <div className="h-full overflow-y-auto">
        <TastingRoomAnalysis 
            data={tastingRoomData} 
            wholesaleStats={stats}
            onDeleteReport={handleDeleteReport} 
        />
    </div>
)}
{activeTab === 'customers' && (
                    <div className="flex flex-col lg:flex-row h-[calc(100vh-140px)] gap-6 -mt-2">
                        {/* LEFT: ENHANCED CUSTOMER LIST */}
                        <div className={`${selectedCustomer ? 'hidden lg:flex' : 'flex'} flex-col lg:w-1/3 h-full`}>
                            <CustomerList 
                                stats={stats} 
                                tags={tags} 
                                archivedCustomers={archivedCustomers}
                                selectedCustomer={selectedCustomer}
                                onSelectCustomer={setSelectedCustomer}
                                onOpenMerge={() => setShowMergeModal(true)}
                                onUploadContacts={processContactsFile}
                            />
                        </div>

                        {/* RIGHT: DETAIL VIEW */}
                        <div className={`${!selectedCustomer ? 'hidden lg:flex' : 'flex'} flex-col lg:w-2/3 h-full`}>
                            {selectedCustomer ? (
                                <div className="h-full overflow-y-auto pr-1">
                                    <CustomerDetailView 
                                        customerName={selectedCustomer} 
                                        stats={stats} 
                                        notes={notes} 
                                        tags={tags} 
                                        contacts={contacts} 
                                        onAddTag={handleAddTag} 
                                        onRemoveTag={handleRemoveTag} 
                                        onBack={() => setSelectedCustomer(null)} 
                                        onEditNote={(e, name)=>{ e.stopPropagation(); setEditingNoteCustomer(name); setTempNote(notes[name]||''); }} 
                                        onSaveContact={handleSaveContact}
                                        onToggleArchive={() => handleToggleArchive(selectedCustomer)}
                                        isArchived={archivedCustomers.has(selectedCustomer)}
                                    />
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full bg-white rounded-xl border border-gray-100 border-dashed text-center p-8 shadow-sm">
                                    <div className="w-20 h-20 bg-blue-50 rounded-full flex items-center justify-center mb-6">
                                        <Icons.Users className="w-10 h-10 text-blue-400" />
                                    </div>
                                    <h3 className="text-xl font-bold text-gray-800 mb-2">Select an Account</h3>
                                    <p className="text-gray-500 max-w-sm mx-auto">
                                        Use the list on the left to filter by Region, City, or Status to find customers.
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}
                {activeTab === 'cities' && (
                    <CityAnalysis 
                        stats={stats} 
                        notes={notes} 
                        tags={tags} 
                        contacts={contacts} 
                        onAddTag={handleAddTag} 
                        onRemoveTag={handleRemoveTag} 
                        onSaveContact={handleSaveContact} 
                        onToggleArchive={handleToggleArchive}
                        archivedCustomers={archivedCustomers}
                        setEditingNoteCustomer={setEditingNoteCustomer}
                        setTempNote={setTempNote}
                        saveNote={saveNote}
                    />
                )}
                {activeTab === 'trends' && (
                    <ProductTrends 
                        stats={stats} 
                        resolveStyle={resolveStyle}
                        hiddenProducts={hiddenProducts} 
                        onToggleHidden={toggleHiddenProduct} 
                    />
                )}
                {activeTab === 'cannibalization' && (
                    <GrowthStrategy 
                        stats={stats} 
                        notes={notes} 
                        tags={tags} 
                        contacts={contacts} 
                        onAddTag={handleAddTag} 
                        onRemoveTag={handleRemoveTag} 
                        onSaveContact={handleSaveContact} 
                        onToggleArchive={handleToggleArchive}
                        archivedCustomers={archivedCustomers}
                        setEditingNoteCustomer={setEditingNoteCustomer}
                        setTempNote={setTempNote}
                        saveNote={saveNote}
                    />
                )}
                {activeTab === 'production' && <ProductionPulse stats={stats} resolveStyle={resolveStyle} />}                
                {activeTab === 'shipping' && <ShippingCalculator stats={stats} />}
                {activeTab === 'map' && (
                 <div className="h-[calc(100vh-140px)] bg-white rounded-xl shadow-sm border overflow-hidden">
                <MapView 
                        customers={stats.topCustomers} 
                        inactiveCustomers={stats.allInactiveCustomers}
                        leads={[]}
                        routeList={routeList}
                        setRouteList={setRouteList}
                    />
                </div>
                )}
            </main>

            {/* NOTE EDITOR MODAL */}
            {editingNoteCustomer && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg p-6">
                        <h3 className="font-bold text-lg mb-4">Edit Note: {editingNoteCustomer}</h3>
                        <textarea 
                            className="w-full h-32 p-3 border rounded mb-4"
                            value={tempNote}
                            onChange={(e) => setTempNote(e.target.value)}
                        />
                        <div className="flex justify-end gap-2">
                            <button onClick={() => setEditingNoteCustomer(null)} className="px-4 py-2 text-gray-600">Cancel</button>
                            <button onClick={saveNote} className="px-4 py-2 bg-blue-600 text-white rounded font-bold">Save</button>
                        </div>
                    </div>
                </div>
            )}

            <SettingsModal 
                isOpen={showSettings} 
                onClose={() => setShowSettings(false)}
                isDark={isDarkMode}
                setIsDark={setIsDarkMode}
                textSize={textSize}
                setTextSize={setTextSize}
                onOpenMerge={() => setShowStyleMerge(true)}
                onDataUpload={handleAppendFile}
            />
            {/* --- ROBUST MERGE MODAL --- */}
            <MergeModal
                isOpen={showStyleMerge}
                onClose={() => setShowStyleMerge(false)}
                title="Merge Beer Styles"
                type="style"
                aliases={styleAliases}
                items={
                    stats 
                    ? Array.from(new Set(
                        [
                            ...stats.allItems.map(i => i.style),
                            ...(includeTR && tastingRoomData ? tastingRoomData.map(d => d.style) : [])
                        ]
                      ))
                      .filter(s => s && typeof s === 'string' && s.trim().length > 0)
                      .sort((a, b) => a.trim().toLowerCase().localeCompare(b.trim().toLowerCase()))
                    : []
                }
                onMerge={(sources, target) => {
                    // Update: Handle Array of Sources
                    setStyleAliases(prev => {
                        const newAliases = { ...prev };
                        sources.forEach(source => {
                            // Map source to target
                            newAliases[source] = target.trim();
                            newAliases[source.trim()] = target.trim();
                        });
                        return newAliases;
                    });
                }}
            />
        </div>
    );
}