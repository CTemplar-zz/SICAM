import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowLeft, Save, Eye } from 'lucide-react';
import { supabase } from './supabase';

export default function SightingForm({ user, onBack, onViewMap }) {
    const [adults, setAdults] = useState(1);
    const [calves, setCalves] = useState(0);
    const [loading, setLoading] = useState(false);
    const [count, setCount] = useState(0);

    // Fetch initial count from Supabase
    useEffect(() => {
        const fetchCount = async () => {
            const { count: total, error } = await supabase
                .from('sightings')
                .select('*', { count: 'exact', head: true })
                .eq('user_id', user.id);

            if (!error) setCount(total || 0);
        };
        fetchCount();
    }, [user.id]);

    const getLocation = () => {
        return new Promise((resolve, reject) => {
            if (!navigator.geolocation) {
                reject(new Error('Geolocalización no soportada por el navegador.'));
            } else {
                navigator.geolocation.getCurrentPosition(
                    (position) => resolve(position.coords),
                    (error) => reject(error),
                    { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
                );
            }
        });
    };

    const saveSighting = async () => {
        setLoading(true);
        try {
            let coords = null;
            try {
                coords = await getLocation();
            } catch (locError) {
                console.warn('No se pudo obtener la ubicación:', locError);
                if (!confirm('No se pudo obtener la ubicación exacta. ¿Guardar de todas formas?')) {
                    setLoading(false);
                    return;
                }
            }

            const { error } = await supabase.from('sightings').insert([
                {
                    user_id: user.id,
                    adults,
                    calves,
                    location: coords ? `POINT(${coords.longitude} ${coords.latitude})` : null,
                    timestamp: new Date().toISOString()
                },
            ]);

            if (!error) {
                setCount(prev => prev + 1);
                alert('¡Avistamiento guardado con éxito!');
            } else {
                throw error;
            }
        } catch (err) {
            console.error(err);
            alert('Error al guardar: ' + err.message);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#A54B46] flex flex-col">
            {/* Header */}
            <div className="p-6 flex items-center gap-4 text-white">
                <button onClick={onBack} className="p-2 bg-white/20 rounded-full">
                    <ArrowLeft size={24} />
                </button>
                <h1 className="text-2xl font-bold uppercase tracking-widest">Bufeo a la Vista</h1>
            </div>

            {/* Form Area */}
            <div className="flex-1 bg-white rounded-t-[3rem] p-8 shadow-2xl">
                <div className="max-w-md mx-auto space-y-8">

                    {/* Adultos Section */}
                    <div className="text-center space-y-4">
                        <h2 className="text-[#A54B46] text-xl font-black uppercase">Adultos</h2>
                        <div className="grid grid-cols-5 gap-3">
                            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => (
                                <button
                                    key={n}
                                    onClick={() => setAdults(n)}
                                    className={`w-14 h-14 md:w-16 md:h-16 rounded-full border-4 text-2xl font-black flex items-center justify-center transition-all ${adults === n ? 'bg-[#A54B46] text-white border-[#A54B46] scale-110 shadow-lg' : 'border-gray-100 text-gray-300'
                                        }`}
                                >
                                    {n}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Crias Section */}
                    <div className="text-center space-y-4">
                        <h2 className="text-[#A54B46] text-xl font-black uppercase">Crías</h2>
                        <div className="grid grid-cols-5 gap-3">
                            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => (
                                <button
                                    key={n}
                                    onClick={() => setCalves(n)}
                                    className={`w-14 h-14 md:w-16 md:h-16 rounded-full border-4 text-2xl font-black flex items-center justify-center transition-all ${calves === n ? 'bg-[#A54B46] text-white border-[#A54B46] scale-110 shadow-lg' : 'border-gray-100 text-gray-300'
                                        }`}
                                >
                                    {n}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Guardar Button */}
                    <button
                        onClick={saveSighting}
                        disabled={loading}
                        className="w-full bg-[#4A8D83] text-white py-4 rounded-xl text-lg font-black uppercase tracking-widest shadow-lg hover:brightness-110 active:scale-95 transition-all"
                    >
                        {loading ? 'Guardando...' : 'Guardar Avistamiento'}
                    </button>

                    {/* Summary Section */}
                    <div className="pt-8 flex items-center justify-between border-t-2 border-gray-50">
                        <div className="text-left">
                            <p className="text-gray-400 text-sm font-bold uppercase tracking-tighter">Avistamientos</p>
                            <p className="text-gray-800 text-lg font-black italic">guardados ({count})</p>
                        </div>
                        <button
                            onClick={onViewMap}
                            className="bg-[#D1E1DF] text-[#4A8D83] px-8 py-3 rounded-xl font-black flex items-center gap-2 shadow-sm"
                        >
                            <Eye size={20} /> VER
                        </button>
                    </div>

                </div>
            </div>
        </div>
    );
}
