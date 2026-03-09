import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { ArrowLeft } from 'lucide-react';
import { supabase } from './supabase';
import L from 'leaflet';

// Fix for default marker icons in Leaflet with Vite
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

// Helper component to center map when data loads
function ChangeView({ center, zoom }) {
    const map = useMap();
    useEffect(() => {
        map.setView(center, zoom);
    }, [center, zoom, map]);
    return null;
}

export default function MapView({ onBack }) {
    const [sightings, setSightings] = useState([]);
    const [center, setCenter] = useState([-14.83, -65.25]);
    const [zoom, setZoom] = useState(6);

    useEffect(() => {
        const fetchSightings = async () => {
            // Intentamos obtener datos de la vista creada
            const { data, error } = await supabase
                .from('sightings_with_coords')
                .select('*');

            if (!error && data) {
                const validData = data.filter(s => s.lng && s.lat);
                setSightings(validData);

                if (validData.length > 0) {
                    const last = validData[validData.length - 1];
                    setCenter([last.lat, last.lng]);
                    setZoom(12);
                }
            } else {
                console.error('Error fetching sightings:', error);
            }
        };
        fetchSightings();
    }, []);

    return (
        <div className="h-screen w-full relative flex flex-col bg-slate-900">
            {/* Header Over Map */}
            <div className="absolute top-0 left-0 right-0 z-[1000] p-6 flex items-center gap-4 bg-gradient-to-b from-black/70 to-transparent pointer-events-none">
                <button
                    onClick={onBack}
                    className="p-3 bg-white rounded-full shadow-2xl pointer-events-auto active:scale-95 transition-all text-[#A54B46]"
                >
                    <ArrowLeft size={24} />
                </button>
                <div>
                    <h1 className="text-xl font-black text-white uppercase tracking-wider drop-shadow-lg">Registros Guardados</h1>
                    <p className="text-white/70 text-xs font-bold uppercase tracking-tighter">Vista con OpenStreetMap</p>
                </div>
            </div>

            <div className="flex-1 w-full z-0">
                <MapContainer
                    center={center}
                    zoom={zoom}
                    scrollWheelZoom={true}
                    style={{ height: '100%', width: '100%' }}
                >
                    <ChangeView center={center} zoom={zoom} />

                    <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {sightings.map(s => (
                        <Marker key={s.id} position={[s.lat, s.lng]}>
                            <Popup>
                                <div className="text-center">
                                    <p className="font-black text-[#A54B46] uppercase mb-1">Avistamiento</p>
                                    <p className="text-sm"><b>Adultos:</b> {s.adults}</p>
                                    <p className="text-sm"><b>Crías:</b> {s.calves}</p>
                                    <p className="text-xs text-gray-400 mt-2">{new Date(s.timestamp).toLocaleString()}</p>
                                </div>
                            </Popup>
                        </Marker>
                    ))}
                </MapContainer>
            </div>

            {/* Stats overlay */}
            <div className="absolute bottom-10 left-6 z-[1000] bg-white/95 backdrop-blur-xl p-5 rounded-[2rem] shadow-2xl border border-white/50 flex flex-col gap-1">
                <p className="text-[#A54B46] font-black uppercase text-[10px] tracking-widest opacity-70">Base de Datos</p>
                <div className="flex items-end gap-2">
                    <p className="text-4xl font-black text-gray-900 italic leading-none">{sightings.length}</p>
                    <p className="text-gray-500 font-bold text-xs uppercase mb-1 tracking-tighter">Registros</p>
                </div>
            </div>
        </div>
    );
}
