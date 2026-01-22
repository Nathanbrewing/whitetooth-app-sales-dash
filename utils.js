import { CITY_COORDINATES } from './constants';

// --- FORMATTING HELPERS ---
export const formatCurrency = (val) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(val);
export const formatLitres = (val) => new Intl.NumberFormat('en-CA', { maximumFractionDigits: 0 }).format(val) + ' L';
export const formatHL = (val) => new Intl.NumberFormat('en-CA', { maximumFractionDigits: 1 }).format(val) + ' hL';
export const formatNumber = (val) => new Intl.NumberFormat('en-CA').format(val);
export const formatPercent = (val) => new Intl.NumberFormat('en-CA', { style: 'percent', minimumFractionDigits: 1 }).format(val);
export const formatDate = (dateObj) => { 
    if (!dateObj || dateObj === 0) return '-'; 
    return new Date(dateObj).toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' }); 
};

// --- DATA CLEANING HELPERS ---
export const normalizeCustomerName = (name) => {
    if (!name) return "Unknown";
    const n = name.trim();
    if (n.match(/Truffle Pigs/i)) return "Truffle Pigs & Kicking Horse Lodge";
    if (n.match(/10 Mile/i)) return "10 Mile - Kitchen";
    if (n.match(/Angry Bear/i)) return "Angry Bear Growlers";
    if (n.match(/Island Restaurant/i)) return "The Island Restaurant";
    return n;
};

export const parseDate = (dateStr) => {
    if (!dateStr) return null;
    
    // 1. Handle Excel Serial Dates
    if (!isNaN(dateStr) && !dateStr.toString().includes('-') && !dateStr.toString().includes('/')) {
        const serial = parseFloat(dateStr);
        if (serial > 20000) { 
            const excelEpoch = new Date(1899, 11, 30);
            return new Date(excelEpoch.getTime() + serial * 86400000);
        }
    }

    const clean = dateStr.toString().trim();

    // 2. ISO dates (YYYY-MM-DD)
    const isoMatch = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (isoMatch) {
        return new Date(parseInt(isoMatch[1]), parseInt(isoMatch[2]) - 1, parseInt(isoMatch[3]));
    }

    // 3. DD-Mon-YYYY
    const monthMap = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5, jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };
    const partsText = clean.match(/^(\d{1,2})[-/ ]([a-zA-Z]+)[-/ ](\d{2,4})$/);
    if (partsText) {
        const d = parseInt(partsText[1]);
        const m = monthMap[partsText[2].toLowerCase()];
        let y = parseInt(partsText[3]);
        if (y < 100) y += 2000;
        if (m !== undefined) return new Date(y, m, d);
    }

    // 4. Fallback (MM/DD/YYYY)
    const parts = clean.split(/[-/.]/);
    if (parts.length === 3) {
        let p1 = parseInt(parts[0]);
        let p2 = parseInt(parts[1]);
        let p3 = parseInt(parts[2]);
        let y, m, day;
        
        if (p3 > 1000) { y = p3; m = p2; day = p1; }       // DD-MM-YYYY
        else if (p1 > 1000) { y = p1; m = p2; day = p3; } // YYYY-MM-DD
        else { y = p3 + 2000; m = p1; day = p2; }         // MM-DD-YY

        if (m > 12 && day <= 12) { const temp = m; m = day; day = temp; }

        const dObj = new Date(y, m - 1, day);
        if (!isNaN(dObj.getTime())) return dObj;
    }
    
    return null;
};

export const getRegion = (city) => {
    if(!city) return "Alberta/Other";
    const c = city.trim().replace(/,?\s?BC$/i, "").trim();
    const kootenays = new Set(["Golden", "Invermere", "Radium Hot Springs", "Radium", "Fairmont Hot Springs", "Canal Flats", "Cranbrook", "Kimberley", "Fernie", "Sparwood", "Elkford", "Field", "Parson", "Nicholson", "Nelson", "Castlegar", "Trail", "Rossland", "Salmo", "Fruitvale", "Kaslo", "Nakusp", "New Denver", "Slocan", "Winlaw", "Creston", "Spillimacheen", "Brisco", "Windermere"]);
    const westOkanagan = new Set(["Revelstoke", "Sicamous", "Salmon Arm", "Canoe", "Enderby", "Armstrong", "Spallumcheen", "Vernon", "Coldstream", "Lumby", "Lake Country", "Kelowna", "West Kelowna", "Peachland", "Summerland", "Penticton", "Oliver", "Osoyoos", "Keremeos", "Princeton", "Kamloops", "Merritt", "Logan Lake", "Chase", "Sorrento", "Blind Bay", "Scotch Creek", "Celista", "Magna Bay", "Anglemont", "Falkland", "Westwold", "Monte Lake", "Barriere", "Clearwater", "Valemount", "McBride", "Blue River"]);
    
    if (kootenays.has(c)) return "Kootenays";
    if (westOkanagan.has(c)) return "West & Okanagan";
    return "Alberta/Other";
};

// Coordinate resolver
export const getCoordinates = (city, customerName = null) => {
    // 1. Check Local Cache (Manual Fixes)
    if (customerName) {
        const cache = JSON.parse(localStorage.getItem('whitetooth_geo_cache') || '{}');
        if (cache[customerName]) return cache[customerName];
    }

    // 2. Generate Seed
    let seed = 0;
    if (customerName) {
        let hash = 0;
        for (let i = 0; i < customerName.length; i++) {
            hash = ((hash << 5) - hash) + customerName.charCodeAt(i);
            hash |= 0;
        }
        seed = (hash % 10000) / 10000; 
    }

    if (!city) return [51.35 + (seed * 0.1), -117.10 + (seed * 0.1)];

    const cleanCity = city.trim().replace(/,?\s?BC$/i, "").replace(/,?\s?AB$/i, "").trim();
    
    let base = CITY_COORDINATES[cleanCity];
    if (!base) {
        const match = Object.keys(CITY_COORDINATES).find(k => k.toLowerCase() === cleanCity.toLowerCase());
        if (match) base = CITY_COORDINATES[match];
    }
    
    if (!base) {
        // Fallback near Golden
        return [51.40 + (seed * 0.05), -116.96 + (seed * 0.05)];
    }

    // Jitter
    const jitterLat = seed * 0.008; 
    const jitterLng = seed * 0.008 * -1;

    return [base[0] + jitterLat, base[1] + jitterLng];
};