import { parseDate, normalizeCustomerName, getRegion } from './utils';
import { MONTHS } from './constants';

// --- 1. WHOLESALE PARSER ---
export const parseRowsToEntities = (rows, mapping, aliasMap = {}) => {
    // IGNORE LIST
    const IGNORED_COLS = new Set([
        "50L Keg Deposit", "20L Keg Deposit", "30L Keg Deposit", "Keg Deposit", 
        "Subtotal", "Discount", "Government Deposit", "Credit", 
        "Shipping", "Adjustment", "Invoice Total", "BC PST", "GST", "Payment Method", 
        "Payments", "Payment Status", "Payment Date", "Payment Comment", "Cases", 
        "Litres", "Invoice Comment", "Warehouse", "Brand", "License Number", 
        "Reference ID", "State", "Country", "Postal Code", 
        "Account Type", "Status", "Notes", "Net Amount", "Tax", "Total", "Balance",
        "Due Date", "Journal Memo", "Liters", "Keg Deposit"
    ]);
    Object.values(mapping).forEach(col => { if (col) IGNORED_COLS.add(col); });

    let parsedItems = [];
    let invoices = []; 
    
    const potentialProductCols = Object.keys(rows[0]).filter(k => !IGNORED_COLS.has(k));

    rows.forEach(row => {
        let customer = row[mapping.customer] || "Unknown";
        if (aliasMap && aliasMap[customer]) {
             customer = aliasMap[customer];
        }
        customer = normalizeCustomerName(customer);
        
        if (customer.match(/^WTB -/i) || customer.match(/Kegs to go/i) || customer.match(/Shopify/i)) return;
        if (customer.match(/AGLC/i) || customer.includes("Saskatchewan Liquor")) return;
        
        const accTypeKey = Object.keys(row).find(k => k.match(/account type/i));
        if (accTypeKey) {
            const type = (row[accTypeKey] || '').toLowerCase();
            if (type.includes('aglc') || type.includes('counter') || type.includes('onsite')) return;
        }

        const date = parseDate(row[mapping.date]);
        if (!date) return;

        const year = date.getFullYear();

        const parseMoney = (val) => {
            if (typeof val === 'number') return val;
            if (!val) return 0;
            return parseFloat(val.toString().replace(/[$,]/g, '')) || 0;
        };

        const subtotal = parseMoney(row[mapping.subtotal]);
        const invoiceId = mapping.invoice ? row[mapping.invoice] : `gen-${date.getTime()}-${Math.random()}`;
        const city = row[mapping.city] || "Unknown";
        
        const rep = mapping.rep ? (row[mapping.rep] || "Unassigned").trim() : "Unassigned";
        const address = mapping.address ? (row[mapping.address] || "").trim() : "";

        invoices.push({ year, month: date.getMonth(), city, address, customer, subtotal, date: date.getTime(), invoiceId, rep });

        potentialProductCols.forEach(prod => {
            const qty = parseMoney(row[prod]);
            if (qty && qty !== 0) {
                let styleName = prod;
                let size = "Unit";

                if (prod.includes(" - ")) {
                    const parts = prod.split(" - ");
                    size = parts[parts.length - 1]; 
                    styleName = parts.slice(0, parts.length - 1).join(" - ");
                }

                const sLower = prod.toLowerCase(); 
                let unitL = 0;

                const kegMatch = sLower.match(/(\d+)\s*l\s*keg/);
                if (kegMatch) {
                    unitL = parseFloat(kegMatch[1]);
                } else {
                    const volMatch = sLower.match(/(\d+)\s*ml/);
                    const packMatch = sLower.match(/(\d+)[- ]pack/);
                    const ml = volMatch ? parseFloat(volMatch[1]) : 0;
                    const count = packMatch ? parseFloat(packMatch[1]) : 1;
                    if (ml > 0) unitL = (ml * count) / 1000;
                    else if (sLower.includes('650ml')) unitL = 0.65;
                }
                
                if (unitL > 0) {
                    parsedItems.push({ 
                        year, month: date.getMonth(), city, customer, product: prod, style: styleName, size: size, 
                        quantity: qty, litres: qty * unitL, date: date.getTime(), invoiceId, rep 
                    });
                }
            }
        });
    });

    return { items: parsedItems, invoices };
};

// --- 2. STATS GENERATOR ---
export const generateStats = (items, invoices, selectedRep) => {
    if (selectedRep && selectedRep !== 'All') {
        items = items.filter(i => i.rep === selectedRep);
        invoices = invoices.filter(i => i.rep === selectedRep);
    }

    const yearsSet = new Set(invoices.map(i => i.year));
    const years = Array.from(yearsSet).sort();

    const overviewByYear = {};
    years.forEach(y => overviewByYear[y] = { litres: 0, revenue: 0, styles: new Set(), customers: new Set() });
    items.forEach(item => { overviewByYear[item.year].litres += item.litres; overviewByYear[item.year].styles.add(item.style); });
    invoices.forEach(inv => { overviewByYear[inv.year].revenue += inv.subtotal; overviewByYear[inv.year].customers.add(inv.customer); });
    const chartDataYear = years.map(y => ({ name: y.toString(), ...overviewByYear[y] }));

    const globalTotalLitres = chartDataYear.reduce((a,b) => a + b.litres, 0);
    const globalTotalRevenue = chartDataYear.reduce((a,b) => a + b.revenue, 0);

    const safeLatestDate = new Date(Math.max(...invoices.map(i => i.date)));
    const safeMaxMonth = safeLatestDate.getMonth();
    const safeMaxDay = safeLatestDate.getDate();

    const annualMetrics = years.map((year, idx) => {
        const current = overviewByYear[year];
        const prev = idx > 0 ? overviewByYear[years[idx-1]] : null;
        let prevRevYTD = 0, prevVolYTD = 0;

        if (prev) {
            if (idx === years.length - 1) {
                    const cutoffDate = new Date(years[idx-1], safeMaxMonth, safeMaxDay, 23, 59, 59);
                    prevRevYTD = invoices.filter(i => i.year === years[idx-1] && i.date <= cutoffDate).reduce((sum, i) => sum + i.subtotal, 0);
                    prevVolYTD = items.filter(i => i.year === years[idx-1] && i.date <= cutoffDate).reduce((sum, i) => sum + i.litres, 0);
            } else {
                    prevRevYTD = prev.revenue;
                    prevVolYTD = prev.litres;
            }
        }
        return { 
            year, revenue: current.revenue, litres: current.litres, 
            revGrowth: prev && prevRevYTD > 0 ? (current.revenue - prevRevYTD) / prevRevYTD : 0, 
            volGrowth: prev && prevVolYTD > 0 ? (current.litres - prevVolYTD) / prevVolYTD : 0, 
            stylesCount: current.styles.size, customerCount: current.customers.size 
        };
    });

    const monthlyData = {};
    years.forEach(y => { for(let m=0; m<12; m++) monthlyData[`${y}-${m}`] = { rev: 0, vol: 0 }; });
    invoices.forEach(inv => { monthlyData[`${inv.year}-${inv.month}`].rev += inv.subtotal; });
    items.forEach(item => { monthlyData[`${item.year}-${item.month}`].vol += item.litres; }); 
    const trendChartData = Object.entries(monthlyData).map(([key, val]) => { 
        const [y, m] = key.split('-'); 
        return { 
            date: `${y}-${parseInt(m)+1}`, fullDate: new Date(y, m, 1).getTime(), revenue: val.rev, volumeHL: val.vol / 100, litres: val.vol, year: parseInt(y), month: parseInt(m), monthName: MONTHS[parseInt(m)] 
        }; 
    }).sort((a,b) => a.fullDate - b.fullDate);

    const seasonalityIndices = {};
    const monthGroups = {};
    trendChartData.forEach(d => {
        if (!monthGroups[d.month]) monthGroups[d.month] = [];
        monthGroups[d.month].push(d.revenue);
    });
    const totalRev = trendChartData.reduce((sum, item) => sum + item.revenue, 0);
    const avgMonthlyRev = totalRev / (trendChartData.length || 1);
    
    for (let i = 0; i < 12; i++) {
        if (monthGroups[i]) {
            const monthAvg = monthGroups[i].reduce((a, b) => a + b, 0) / monthGroups[i].length;
            seasonalityIndices[i] = monthAvg / (avgMonthlyRev || 1);
        } else {
            seasonalityIndices[i] = 1.0;
        }
    }

    const cityMap = {};
    const regionMap = {};
    const processGeo = (list, isRev) => {
        list.forEach(obj => {
            const r = getRegion(obj.city);
            const val = isRev ? obj.subtotal : obj.litres;
            const key = isRev ? 'revenue' : 'litres';
            const totalKey = isRev ? 'totalRevenue' : 'totalLitres';
            const yearKey = isRev ? 'revenueByYear' : 'litresByYear';

            if (!cityMap[obj.city]) cityMap[obj.city] = { name: obj.city, region: r, totalLitres: 0, litresByYear: {}, revenueByYear: {}, totalRevenue: 0 };
            cityMap[obj.city][totalKey] += val;
            cityMap[obj.city][yearKey][obj.year] = (cityMap[obj.city][yearKey][obj.year] || 0) + val;

            if (!regionMap[r]) regionMap[r] = { name: r, totalLitres: 0, litresByYear: {}, revenueByYear: {}, totalRevenue: 0 };
            regionMap[r][totalKey] += val;
            regionMap[r][yearKey][obj.year] = (regionMap[r][yearKey][obj.year] || 0) + val;
        });
    };
    processGeo(items, false);
    processGeo(invoices, true);

    const topCitiesList = Object.values(cityMap).map(c => { const row = { ...c }; years.forEach(y => { row[`revenue_${y}`] = c.revenueByYear[y] || 0; row[`litres_${y}`] = c.litresByYear[y] || 0; }); return row; });
    const topRegionsList = Object.values(regionMap).map(r => { const row = { ...r }; years.forEach(y => { row[`revenue_${y}`] = r.revenueByYear[y] || 0; row[`litres_${y}`] = r.litresByYear[y] || 0; }); return row; });

    const custMap = {};
    const maxDate = invoices.reduce((max, inv) => Math.max(max, inv.date), 0);
    const oneYearAgoTime = new Date(maxDate).setFullYear(new Date(maxDate).getFullYear() - 1);
    
    invoices.forEach(inv => {
        if (!custMap[inv.customer]) {
            custMap[inv.customer] = { name: inv.customer, city: inv.city, address: inv.address, totalRevenue: 0, uniqueInvoices: new Set(), lastOrder: 0, revByYear: {}, tier: 'C' };
        }
        if (!custMap[inv.customer].address && inv.address) custMap[inv.customer].address = inv.address;
        custMap[inv.customer].totalRevenue += inv.subtotal;
        custMap[inv.customer].uniqueInvoices.add(inv.invoiceId);
        custMap[inv.customer].lastOrder = Math.max(custMap[inv.customer].lastOrder, inv.date);
        custMap[inv.customer].revByYear[inv.year] = (custMap[inv.customer].revByYear[inv.year] || 0) + inv.subtotal;
    });

    Object.values(custMap).forEach(c => {
        const invoicesLTM = invoices.filter(i => i.customer === c.name && i.date >= oneYearAgoTime).map(i => i.invoiceId);
        c.ltmUniqueOrders = new Set(invoicesLTM).size;
        c.isRepeat = c.ltmUniqueOrders >= 2;
        c.orderFreqDays = c.ltmUniqueOrders > 1 ? Math.round(365 / c.ltmUniqueOrders) : null;
        if (c.totalRevenue > 10000) c.tier = "A"; else if (c.totalRevenue > 5000) c.tier = "B";
    });
    
    items.forEach(i => { 
        if (custMap[i.customer]) {
            if (!custMap[i.customer].totalLitres) custMap[i.customer].totalLitres = 0; 
            custMap[i.customer].totalLitres += i.litres; 
            if (!custMap[i.customer].litByYear) custMap[i.customer].litByYear = {}; 
            custMap[i.customer].litByYear[i.year] = (custMap[i.customer].litByYear[i.year] || 0) + i.litres;
        }
    });

    const currentYear = years[years.length - 1];
    const prevYear = years.length > 1 ? years[years.length - 2] : null;
    const globalCurrentYearRevenue = overviewByYear[currentYear] ? overviewByYear[currentYear].revenue : 0;
    const globalPrevYearRevenue = prevYear ? (overviewByYear[prevYear]?.revenue || 0) : 0;

    let topCustomersList = Object.values(custMap).map(c => { 
        const dates = Array.from(c.uniqueInvoices).map(id => invoices.find(i => i.invoiceId === id)?.date || 0).sort((a,b) => a - b);
        let avgInterval = 0;
        if (dates.length > 1) {
            let sumDiff = 0;
            for(let i = 1; i < dates.length; i++) sumDiff += (dates[i] - dates[i-1]);
            avgInterval = (sumDiff / (dates.length - 1)) / (1000 * 60 * 60 * 24);
        }
        const row = { ...c, orderCount: c.uniqueInvoices.size, lastOrderDate: c.lastOrder, totalLitres: c.totalLitres || 0, avgInterval: avgInterval }; 
        years.forEach(y => { row[`revenue_${y}`] = c.revByYear[y] || 0; row[`litres_${y}`] = c.litByYear?.[y] || 0; }); 
        return row; 
    });

    topCustomersList.sort((a, b) => (b[`revenue_${currentYear}`] || 0) - (a[`revenue_${currentYear}`] || 0));
    let runningTotal = 0;
    topCustomersList = topCustomersList.map(c => {
        const currentYearRev = c[`revenue_${currentYear}`] || 0;
        runningTotal += currentYearRev;
        const cumulativePercent = globalCurrentYearRevenue > 0 ? runningTotal / globalCurrentYearRevenue : 1;
        let paretoClass = 'C';
        if (currentYearRev > 0) {
            if (cumulativePercent <= 0.80) paretoClass = 'A';
            else if (cumulativePercent <= 0.95) paretoClass = 'B';
        }
        let prevClass = 'C';
        if (prevYear && c[`revenue_${prevYear}`] > 0) {
            const share = c[`revenue_${prevYear}`] / globalPrevYearRevenue;
            if (share > 0.01) prevClass = 'A'; 
            else if (share > 0.002) prevClass = 'B'; 
        }
        return { ...c, paretoClass, prevClass };
    });

    const allInactiveCustomers = topCustomersList.filter(c => c.lastOrder > 0 && (maxDate - c.lastOrder) > (75 * 24 * 60 * 60 * 1000) && c.totalRevenue > 0);
    
    const styleMap = {};
    items.forEach(i => { if (!styleMap[i.style]) styleMap[i.style] = { name: i.style, totalLitres: 0, byYear: {} }; styleMap[i.style].totalLitres += i.litres; styleMap[i.style].byYear[i.year] = (styleMap[i.style].byYear[i.year] || 0) + i.litres; });
    const topStylesList = Object.values(styleMap).sort((a,b) => b.totalLitres - a.totalLitres).map(s => { const row = { ...s }; years.forEach(y => row[y] = s.byYear[y] || 0); return row; });

    return { 
        chartDataYear, topCities: topCitiesList, topRegions: topRegionsList, topCustomers: topCustomersList, 
        topStyles: topStylesList, years, globalTotalLitres, globalTotalRevenue, trendChartData, 
        allItems: items, allInvoices: invoices, allInactiveCustomers, maxDate, annualMetrics, seasonalityIndices,
        cities: topCitiesList.map(c => c.name), customers: topCustomersList.map(c => c.name), styles: topStylesList.map(s => s.name), reps: ["All", ...new Set(invoices.map(i => i.rep).filter(r => r))].sort()
    };
};

// --- 3. HELPER: NORMALIZE STYLE NAMES ---
const normalizeStyle = (name) => {
    let n = name.trim();
    
    const removables = ['Growler Fill', 'Growler', 'Howler Fill', 'Howler', 'Keg', 'Cans', 'Can', 'Bottles', 'Bottle', 'Taster', 'Pint', 'Sleeve', 'Glass', 'Pitcher'];
    removables.forEach(term => { n = n.replace(new RegExp(`\\b${term}\\b`, 'gi'), ''); });

    n = n.replace(/\s+/g, ' ').trim();

    const lower = n.toLowerCase();
    if (lower === 'whitetooth session ale') return 'Whitetooth Session';
    if (lower.includes('speed metal') && lower.includes('stout')) return 'Speed Metal Stout';
    if (lower.includes('thread the needle')) return 'Thread the Needle';
    if (lower.includes('launchpad')) return 'Launch Pad Rye Ale';
    if (lower.includes('nomad cider')) return 'Nomad Cider';
    if (lower.includes('6th anniversary')) return '6th Anniversary Stout';
    if (lower.includes('old age') && lower.includes('treachery')) return 'Old Age & Treachery';
    
    return n;
};

// --- 4. HELPER: PARSE VOLUME (IMPROVED) ---
const parseVolumeAndStyle = (itemName) => {
    let cleanName = itemName.trim(); 
    let volume = 0;
    const lower = cleanName.toLowerCase();

    // 1. Explicit Special Items
    if (lower.includes('flight')) return { volume: 0.6, style: 'Flight' }; // Approx 0.6L
    if (lower.includes('6 mountain mix')) return { volume: 2.13, style: 'Mix Pack' }; // 6x355ml
    
    // 2. Scan for Specific Pack Sizes first (to override single unit logic)
    if (lower.startsWith('4 pack')) volume = 1.89; // 4 x 473ml
    else if (lower.startsWith('6 pack')) volume = 2.13; // 6 x 355ml
    
    // 3. Scan for Volume Keywords
    else if (lower.includes('30l') || lower.includes('30 litre')) volume = 30.0; 
    else if (lower.includes('50l') || lower.includes('50 litre')) volume = 50.0;
    else if (lower.includes('20l') || lower.includes('20 litre')) volume = 20.0;
    else if (lower.includes('1.89l')) volume = 1.89;
    else if (lower.includes('0.95l') || lower.includes('1l')) volume = 1.0;
    else if (lower.includes('650ml')) volume = 0.65;
    else if (lower.includes('500ml')) volume = 0.5;
    else if (lower.includes('473ml') || lower.includes('16oz')) volume = 0.473; 
    else if (lower.includes('400ml')) volume = 0.4;
    else if (lower.includes('355ml') || lower.includes('12oz')) volume = 0.355; 
    else if (lower.includes('330ml')) volume = 0.33;
    else if (lower.includes('20oz') || lower.includes('568ml')) volume = 0.568;
    
    // 4. Fallback for keywords if no numbers found
    else if (volume === 0) {
        if (lower.includes('pint')) volume = 0.568; // Default to 20oz (Imperial Pint)
        else if (lower.includes('sleeve')) volume = 0.355; // Default to 12oz
        else if (lower.includes('glass')) volume = 0.355; 
        else if (lower.includes('growler')) volume = 1.89; 
        else if (lower.includes('howler')) volume = 0.95; 
    }

    // 5. Clean up the Style Name (Remove volumes and pack types)
    let style = cleanName
        .replace(/(\d+\.?\d*)\s*(l|ml|oz)/gi, '') // Remove "50L", "473ml"
        .replace(/\b(Pint|Sleeve|Glass|Growler|Howler|Fill|Cans|Bottles|Keg|Pack)\b/gi, '') 
        .replace(/^\d+\s+/, '') // Remove leading numbers like "4 "
        .replace(/\s+/g, ' ') 
        .trim();

    if (style.endsWith('-')) style = style.slice(0, -1).trim();
    style = normalizeStyle(style);
    
    return { volume, style };
};

// --- 5. TOUCHBISTRO SUMMARY PARSER (FIXED) ---
export const parseTouchBistroSummary = (file, rows) => {
    let reportDate = new Date();
    
    // Attempt to parse date from filename (YYYY-MM-DD)
    const dateMatch = file.name.match(/(\d{4})-(\d{2})-(\d{2})/);
    if (dateMatch) {
        const y = parseInt(dateMatch[1]);
        const m = parseInt(dateMatch[2]) - 1; 
        const d = parseInt(dateMatch[3]);
        reportDate = new Date(y, m, d);
    }

    const year = reportDate.getFullYear();
    const month = reportDate.getMonth();
    // Unique ID for this specific file upload
    const reportId = `TB-Report-${year}-${month}-${file.lastModified || Date.now()}`;

    const parsedItems = [];
    
    rows.forEach(row => {
        const getVal = (key) => {
            const exact = row[key];
            if (exact !== undefined) return exact;
            const trimmed = Object.keys(row).find(k => k.trim() === key);
            return trimmed ? row[trimmed] : undefined;
        };

        const itemRaw = getVal('Menu Item');
        const category = getVal('Sales Category');

        // 1. CRITICAL: IGNORE SUMMARY ROWS
        if (!itemRaw || typeof itemRaw !== 'string') return;
        if (itemRaw.toUpperCase().includes('REPORT SUMMARY')) return;
        if (itemRaw.toUpperCase().includes('TOTAL')) return;

        // 2. EXCLUDE NON-REVENUE ITEMS
        // Kept Food/Merch, removed Deposits/Gift Cards
        if (['Rentals', 'Deposits', 'Gift Cards'].includes(category)) return;

        // 3. PARSE NUMBERS (Handle commas in currency "1,200.00")
        const qtyStr = (getVal('Menu Item Quantity') || '0').toString().replace(/,/g, '');
        const netSalesStr = (getVal('Net Sales') || '0').toString().replace(/[$,]/g, '');
        
        const qty = parseFloat(qtyStr);
        const netSales = parseFloat(netSalesStr);
        
        if (qty === 0 && netSales === 0) return;

        let unitL = 0;
        let cleanStyle = itemRaw;

        if (category === 'Merchandise' || category === 'Food' || category === 'Non-Alcoholic Drinks') {
            cleanStyle = itemRaw; 
            unitL = 0; 
        } 
        else if (category === 'Alcohol' || getVal('Menu Group') === 'Beer') {
            const result = parseVolumeAndStyle(itemRaw);
            unitL = result.volume;
            cleanStyle = result.style;
        }

        parsedItems.push({
            reportId,
            year,
            month,
            dateObj: reportDate,
            product: itemRaw.trim(),
            style: cleanStyle,
            category: category,
            group: getVal('Menu Group'),
            quantity: qty,
            revenue: netSales, // Using Net Sales specifically
            litres: qty * unitL,
            isTastingRoom: true
        });
    });

    return parsedItems;
};
// --- 6. LEGACY TB PARSER (Optional) ---
export const parseTouchBistroRows = (rows) => { return { items: [], invoices: [] }; };