import React, { useState, useMemo, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { getCoordinates, formatCurrency, formatDate } from '../utils';
import * as Icons from './Icons';

// --- HELPER: AUTO-ZOOM ---
const AutoFitBounds = ({ markers }) => {
    const map = useMap();
    useEffect(() => {
        if (markers.length > 0) {
            const bounds = L.latLngBounds(markers.map(m => m.coords));
            if (bounds.isValid()) map.fitBounds(bounds, { padding: [50, 50] });
        }
    }, [markers, map]);
    return null;
};

// --- MAIN COMPONENT ---
export default function MapView({ customers, inactiveCustomers, leads = [], routeList, setRouteList }) {
    const [searchTerm, setSearchTerm] = useState('');
    const [filters, setFilters] = useState({ active: true, inactive: true, leads: true });
    const [routeGeo, setRouteGeo] = useState(null); // Local state for the blue line
    const [isOptimizing, setIsOptimizing] = useState(false);

    // --- 1. DATA PREP ---
    const mapData = useMemo(() => {
        const routeSet = new Set(routeList.map(c => c.name));
        const allPoints = [];
        const maxDate = new Date().getTime(); 

        const process = (list, type) => {
            if (!list) return;
            list.forEach(c => {
                if (routeSet.has(c.name)) return; // Hide if already on route
                
                const coords = getCoordinates(c.city, c.name);
                if (!coords || isNaN(coords[0])) return;

                // Style Logic
                const lastOrder = c.lastOrder || 0;
                const daysSince = lastOrder ? Math.floor((maxDate - lastOrder) / (86400000)) : 999;
                let color = '#9ca3af'; 
                let status = 'Lead';

                if (type !== 'lead') {
                    if (daysSince <= 45) { color = '#10b981'; status = 'Active'; }
                    else if (daysSince <= 90) { color = '#f59e0b'; status = 'Slipping'; }
                    else { color = '#ef4444'; status = 'Inactive'; }
                }

                let size = 12;
                let border = 2;
                if (c.totalRevenue > 25000) { size = 20; border = 3; }
                else if (c.totalRevenue > 10000) { size = 16; border = 2; }

                allPoints.push({ ...c, coords, type, color, size, border, status, daysSince });
            });
        };

        if (filters.active) process(customers, 'active');
        if (filters.inactive) process(inactiveCustomers, 'inactive');
        if (filters.leads) process(leads, 'lead');

        return allPoints;
    }, [customers, inactiveCustomers, leads, routeList, filters]);

    // --- 2. ROUTE ACTIONS ---
    const addToRoute = (customer) => {
        if (!routeList.find(c => c.name === customer.name)) {
            setRouteList([...routeList, customer]);
        }
    };

    const removeFromRoute = (index) => {
        const newList = [...routeList];
        newList.splice(index, 1);
        setRouteList(newList);
    };

    const moveRouteItem = (index, direction) => {
        const newList = [...routeList];
        const target = index + direction;
        if (target >= 0 && target < newList.length) {
            [newList[index], newList[target]] = [newList[target], newList[index]];
            setRouteList(newList);
        }
    };

    const optimizeRoute = async () => {
        if (routeList.length < 2) return;
        setIsOptimizing(true);
        try {
            const coordsString = routeList.map(c => {
                const ll = getCoordinates(c.city, c.name);
                return `${ll[1]},${ll[0]}`; // OSRM needs Lon,Lat
            }).join(';');

            const url = `https://router.project-osrm.org/trip/v1/driving/${coordsString}?source=first&roundtrip=false&geometries=geojson&overview=full`;
            const res = await fetch(url);
            const data = await res.json();

            if (data.code === 'Ok' && data.trips[0]) {
                // Reorder List based on optimization
                const waypoints = data.waypoints.sort((a, b) => a.waypoint_index - b.waypoint_index);
                const newRoute = waypoints.map(wp => routeList[wp.original_index]);
                
                setRouteList(newRoute);
                
                // Draw Line
                if (data.trips[0].geometry) {
                    const latLngs = data.trips[0].geometry.coordinates.map(p => [p[1], p[0]]);
                    setRouteGeo(latLngs);
                }
            }
        } catch (err) {
            alert("Optimization failed. Server might be busy.");
        } finally {
            setIsOptimizing(false);
        }
    };

    // --- 3. CUSTOM ICONS ---
    const createCustomIcon = (p) => L.divIcon({
        className: 'custom-pin',
        html: `<div class="custom-marker" style="background:${p.color}; width:${p.size}px; height:${p.size}px; border:${p.border}px solid white;"></div>`,
        iconSize: [p.size, p.size], iconAnchor: [p.size/2, p.size/2], popupAnchor: [0, -10]
    });

    const createRouteIcon = (i) => L.divIcon({
        className: 'route-pin',
        html: `<div class="route-marker">${i}</div>`,
        iconSize: [28, 28], iconAnchor: [14, 14], popupAnchor: [0, -14]
    });

    return (
        <div className="flex flex-col lg:flex-row h-full gap-4">
            
            {/* LEFT: MAP CONTAINER */}
            <div className="lg:w-3/4 h-full bg-white rounded-xl shadow-sm border overflow-hidden relative">
                <MapContainer center={[51.30, -116.96]} zoom={7} style={{ height: "100%", width: "100%" }}>
                    <TileLayer attribution='&copy; CARTO' url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png" />
                    
                    {/* Non-Route Pins */}
                    {mapData.map((p, idx) => (
                        <Marker key={`p-${idx}`} position={p.coords} icon={createCustomIcon(p)}>
                            <Popup>
                                <div className="p-2">
                                    <div className="font-bold text-sm">{p.name}</div>
                                    <div className="text-xs text-gray-500 mb-2">{p.city} • {formatCurrency(p.totalRevenue)}</div>
                                    <button onClick={() => addToRoute(p)} className="w-full bg-blue-600 text-white text-xs font-bold py-1 rounded">
                                        + Add to Route
                                    </button>
                                </div>
                            </Popup>
                        </Marker>
                    ))}

                    {/* Route Pins */}
                    {routeList.map((c, i) => {
                        const coords = getCoordinates(c.city, c.name);
                        if (!coords) return null;
                        return (
                            <Marker key={`r-${i}`} position={coords} icon={createRouteIcon(i + 1)}>
                                <Popup><div className="font-bold text-center">Stop #{i + 1}<br/>{c.name}</div></Popup>
                            </Marker>
                        );
                    })}

                    {/* Route Line */}
                    {routeGeo && <Polyline positions={routeGeo} pathOptions={{ color: '#2563eb', weight: 4, dashArray: '10, 10' }} />}
                    
                    <AutoFitBounds markers={[...mapData, ...routeList.map(c => ({ coords: getCoordinates(c.city, c.name) })).filter(c=>c.coords)]} />
                </MapContainer>

                {/* Legend */}
                <div className="absolute bottom-4 left-4 z-[400] bg-white/90 p-3 rounded-lg shadow-lg text-xs border">
                    <div className="font-bold mb-1 text-gray-500">Account Health</div>
                    <div className="flex items-center"><span className="w-2 h-2 rounded-full bg-green-500 mr-2"></span> Active</div>
                    <div className="flex items-center"><span className="w-2 h-2 rounded-full bg-amber-500 mr-2"></span> Slipping</div>
                    <div className="flex items-center"><span className="w-2 h-2 rounded-full bg-red-500 mr-2"></span> Inactive</div>
                </div>
            </div>

            {/* RIGHT: SIDEBAR */}
            <div className="lg:w-1/4 h-full bg-white rounded-xl shadow-sm border flex flex-col">
                {/* Header */}
                <div className="p-4 border-b bg-gray-50">
                    <h3 className="text-sm font-bold text-gray-700 mb-3 flex items-center"><Icons.MapIcon className="w-4 h-4 mr-2"/> Route Planner</h3>
                    
                    {/* Filters */}
                    <div className="flex gap-2 mb-3">
                        {['active', 'inactive', 'leads'].map(f => (
                            <label key={f} className="flex items-center text-xs cursor-pointer">
                                <input type="checkbox" checked={filters[f]} onChange={e => setFilters({...filters, [f]: e.target.checked})} className="mr-1 rounded text-blue-600"/>
                                <span className="capitalize">{f}</span>
                            </label>
                        ))}
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <Icons.Search className="w-3 h-3 absolute left-2.5 top-2.5 text-gray-400"/>
                        <input 
                            type="text" 
                            placeholder="Search map..." 
                            className="w-full pl-8 pr-2 py-2 text-xs border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            value={searchTerm}
                            onChange={e => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && (
                            <div className="absolute top-full left-0 w-full bg-white border shadow-xl rounded-lg mt-1 max-h-48 overflow-y-auto z-50">
                                {[...customers, ...inactiveCustomers]
                                    .filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase()))
                                    .slice(0, 5)
                                    .map((c, i) => (
                                        <div key={i} onClick={() => { addToRoute(c); setSearchTerm(''); }} className="p-2 hover:bg-blue-50 cursor-pointer text-xs border-b">
                                            <div className="font-bold">{c.name}</div>
                                            <div className="text-gray-500">{c.city}</div>
                                        </div>
                                    ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Route List */}
                <div className="flex-1 overflow-y-auto p-2 bg-gray-50">
                    {routeList.length === 0 ? (
                        <div className="text-center p-8 text-gray-400 text-xs">No stops added yet.</div>
                    ) : (
                        routeList.map((c, i) => (
                            <div key={i} className="bg-white p-2 mb-2 rounded border shadow-sm flex items-start group">
                                <div className="bg-blue-600 text-white w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold mt-0.5 mr-2 flex-shrink-0">{i+1}</div>
                                <div className="flex-1 min-w-0">
                                    <div className="font-bold text-xs truncate">{c.name}</div>
                                    <div className="text-[10px] text-gray-500">{c.city}</div>
                                </div>
                                <div className="flex flex-col gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <button onClick={() => moveRouteItem(i, -1)} className="text-gray-400 hover:text-blue-600"><Icons.ChevronUp className="w-3 h-3"/></button>
                                    <button onClick={() => moveRouteItem(i, 1)} className="text-gray-400 hover:text-blue-600"><Icons.ChevronDown className="w-3 h-3"/></button>
                                    <button onClick={() => removeFromRoute(i)} className="text-gray-400 hover:text-red-600"><Icons.X className="w-3 h-3"/></button>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Footer Actions */}
                <div className="p-4 border-t bg-white">
                    <button 
                        onClick={optimizeRoute} 
                        disabled={routeList.length < 2 || isOptimizing}
                        className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded shadow-sm disabled:opacity-50 flex items-center justify-center"
                    >
                        {isOptimizing ? <Icons.RefreshCcw className="w-3 h-3 animate-spin mr-2"/> : <Icons.RouteIcon className="w-3 h-3 mr-2"/>}
                        {isOptimizing ? 'Optimizing...' : 'Optimize Route'}
                    </button>
                    <div className="flex gap-2 mt-2">
                        <button 
                            onClick={() => {
                                const url = `https://www.google.com/maps/dir/${routeList.map(c => encodeURIComponent(c.name + ' ' + c.city)).join('/')}`;
                                window.open(url, '_blank');
                            }}
                            className="flex-1 py-2 bg-green-600 hover:bg-green-700 text-white text-xs font-bold rounded shadow-sm flex items-center justify-center"
                        >
                            <Icons.MapIcon className="w-3 h-3 mr-1"/> Google Maps
                        </button>
                        <button 
                            onClick={() => setRouteList([])}
                            className="px-3 py-2 border text-red-500 hover:bg-red-50 text-xs font-bold rounded"
                        >
                            Clear
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}