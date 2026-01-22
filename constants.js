export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#6366f1', '#64748b', '#14b8a6', '#f43f5e'];

export const REQUIRED_FIELDS = [
    { key: 'date', label: 'Date Column', required: true, autoMatch: ['date', 'invoice date', 'inv date'] },
    { key: 'customer', label: 'Customer Name', required: true, autoMatch: ['customer', 'client', 'bill to', 'name'] },
    { key: 'address', label: 'Street Address', required: false, autoMatch: ['address', 'street', 'billing address', 'shipping address'] },
    { key: 'city', label: 'City', required: true, autoMatch: ['city', 'shipping city', 'town'] },
    { key: 'subtotal', label: 'Revenue (Subtotal)', required: true, autoMatch: ['subtotal', 'net amount', 'amount', 'total'] },
    { key: 'invoice', label: 'Invoice ID', required: false, autoMatch: ['invoice', 'ref', 'inv#', 'id'] },
    { key: 'rep', label: 'Sales Rep', required: false, autoMatch: ['rep', 'sales rep', 'salesperson'] },
    { key: 'contact_name', label: 'Contact Name', required: false, autoMatch: ['contact', 'manager', 'owner'] },
    { key: 'phone', label: 'Phone Number', required: false, autoMatch: ['phone', 'cell', 'mobile'] },
    { key: 'email', label: 'Email', required: false, autoMatch: ['email', 'e-mail'] },
    { key: 'comments', label: 'Invoice Comments', required: false, autoMatch: ['comment', 'note', 'memo'] }
];

export const CITY_COORDINATES = {
    // --- KOOTENAYS ---
    "Golden": [51.30, -116.96], "Invermere": [50.51, -116.03], "Radium Hot Springs": [50.62, -116.07], "Radium": [50.62, -116.07],
    "Fairmont Hot Springs": [50.33, -115.85], "Canal Flats": [50.15, -115.81], "Cranbrook": [49.51, -115.76], "Kimberley": [49.67, -115.97],
    "Fernie": [49.50, -115.06], "Sparwood": [49.73, -114.88], "Elkford": [50.02, -114.94], "Field": [51.39, -116.48], 
    "Parson": [51.06, -116.64], "Nicholson": [51.24, -116.93], "Spillimacheen": [50.92, -116.39], "Brisco": [50.82, -116.29],
    "Windermere": [50.46, -115.99], "Jaffray": [49.37, -115.30], "Elko": [49.30, -115.11], "Moyie": [49.28, -115.83],
    "Wasa": [49.79, -115.74], "Skookumchuck": [49.92, -115.72], "Edgewater": [50.70, -116.13], "Wilmer": [50.55, -116.02],
    "Panorama": [50.46, -116.24], "Marysville": [49.64, -115.95], "Wynndel": [49.18, -116.55], "Yahk": [49.08, -116.09],

    // --- WEST KOOTENAYS ---
    "Nelson": [49.49, -117.29], "Castlegar": [49.32, -117.65], "Trail": [49.09, -117.71], "Rossland": [49.07, -117.80], 
    "Salmo": [49.19, -117.28], "Fruitvale": [49.11, -117.54], "Kaslo": [49.91, -116.90], "Nakusp": [50.24, -117.80], 
    "New Denver": [49.99, -117.37], "Slocan": [49.76, -117.47], "Winlaw": [49.61, -117.56], "Creston": [49.09, -116.51],
    "Christina Lake": [49.04, -118.21], "Grand Forks": [49.03, -118.44], "Greenwood": [49.09, -118.67], "Midway": [49.01, -118.77],
    "Rock Creek": [49.06, -119.00], "Beaverdell": [49.43, -119.09], "Montrose": [49.08, -117.59], "Warfield": [49.09, -117.74],
    "Genelle": [49.26, -117.68], "Robson": [49.34, -117.69], "Shoreacres": [49.37, -117.58], "Thrums": [49.34, -117.54],
    "Balfour": [49.63, -116.97], "Procter": [49.63, -116.92], "Ainsworth": [49.80, -116.91], "Silverton": [49.95, -117.36],
    "Crawford Bay": [49.65, -116.82], "Riondel": [49.76, -116.85],

    // --- OKANAGAN / SHUSWAP ---
    "Revelstoke": [50.99, -118.19], "Sicamous": [50.84, -118.98], "Salmon Arm": [50.70, -119.27], "Canoe": [50.75, -119.23], 
    "Enderby": [50.55, -119.14], "Armstrong": [50.44, -119.20], "Spallumcheen": [50.45, -119.20], "Vernon": [50.26, -119.27], 
    "Coldstream": [50.22, -119.25], "Lumby": [50.25, -118.96], "Lake Country": [50.07, -119.41], "Kelowna": [49.88, -119.44], 
    "West Kelowna": [49.86, -119.58], "Westbank": [49.83, -119.60], "Peachland": [49.77, -119.74], "Summerland": [49.60, -119.67], 
    "Penticton": [49.49, -119.59], "Oliver": [49.18, -119.55], "Osoyoos": [49.03, -119.46], "Keremeos": [49.20, -119.82], 
    "Princeton": [49.45, -120.50], "Kamloops": [50.67, -120.32], "Merritt": [50.11, -120.78], "Logan Lake": [50.49, -120.81], 
    "Chase": [50.81, -119.68], "Sorrento": [50.88, -119.52], "Blind Bay": [50.90, -119.38], "Scotch Creek": [50.94, -119.47],
    "Celista": [50.96, -119.37], "Magna Bay": [50.98, -119.30], "Anglemont": [51.01, -119.18], "Falkland": [50.49, -119.55],
    "Westwold": [50.47, -119.74], "Monte Lake": [50.49, -119.85], "Barriere": [51.18, -120.12], "Clearwater": [51.65, -120.03],
    "Valemount": [52.83, -119.26], "McBride": [53.30, -120.17], "Blue River": [52.11, -119.30],

    // --- ALBERTA / ROCKIES ---
    "Calgary": [51.04, -114.07], "Banff": [51.17, -115.57], "Canmore": [51.08, -115.36], "Lake Louise": [51.42, -116.17], 
    "Jasper": [52.87, -118.08], "Edmonton": [53.54, -113.49], "Red Deer": [52.26, -113.81], "Lethbridge": [49.69, -112.84], 
    "Medicine Hat": [50.02, -110.67], "Cochrane": [51.19, -114.47], "Airdrie": [51.29, -114.01], "Okotoks": [50.72, -113.97],
    "High River": [50.58, -113.87], "Strathmore": [51.04, -113.40], "Chestermere": [51.05, -113.82], "Kananaskis": [50.93, -115.14],
    "Dead Man's Flats": [51.05, -115.27], "Exshaw": [51.08, -115.15], "Harvie Heights": [51.10, -115.40],

    // --- COAST / LOWER MAINLAND ---
    "Whistler": [50.11, -122.95], "Squamish": [49.70, -123.15], "Vancouver": [49.28, -123.12], "Victoria": [48.42, -123.36],
    "Nanaimo": [49.16, -123.94], "Burnaby": [49.24, -122.98], "Surrey": [49.19, -122.84], "Coquitlam": [49.28, -122.79], 
    "Langley": [49.10, -122.66], "Abbotsford": [49.05, -122.33], "Chilliwack": [49.15, -121.95], "Hope": [49.38, -121.44],
    "Pemberton": [50.32, -122.80], "Sechelt": [49.47, -123.75], "Gibsons": [49.40, -123.50], "Powell River": [49.83, -124.52]
};