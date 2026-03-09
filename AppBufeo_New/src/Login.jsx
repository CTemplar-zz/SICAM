import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { LogIn, User, Lock, Loader2 } from 'lucide-react';
import { supabase } from './supabase';

export default function Login({ onLogin }) {
    const [loading, setLoading] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState(null);

    const handleLogin = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError(null);

        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password,
        });

        if (error) {
            console.error('Supabase Auth Error:', error);
            setError(error.message || 'Error de conexión.');
            setLoading(false);
        } else {
            onLogin(data.user);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-login p-4">
            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass w-full max-w-md p-8 rounded-3xl"
            >
                <div className="flex flex-col items-center mb-8">
                    <motion.div
                        initial={{ scale: 0.8 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.5, type: 'spring' }}
                        className="w-24 h-24 mb-4 bg-white/10 rounded-full flex items-center justify-center p-2"
                    >
                        <img src="/src/assets/assets_images_ingresar.png" alt="Bufeo Logo" className="w-full h-auto object-contain" />
                    </motion.div>
                    <h1 className="text-3xl font-bold gradient-text">Bufeo Boliviano</h1>
                    <p className="text-white/60 text-sm mt-2">Monitoreo y Conservación</p>
                </div>

                <form onSubmit={handleLogin} className="space-y-6">
                    <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80 flex items-center gap-2">
                            <User size={16} /> Usuario / Email
                        </label>
                        <input
                            type="email"
                            placeholder="ejemplo@correo.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="space-y-2">
                        <label className="text-sm font-medium text-white/80 flex items-center gap-2">
                            <Lock size={16} /> Contraseña
                        </label>
                        <input
                            type="password"
                            placeholder="••••••••"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                        />
                    </div>

                    {error && (
                        <motion.p
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="text-red-400 text-sm text-center"
                        >
                            {error}
                        </motion.p>
                    )}

                    <button
                        type="submit"
                        className="primary w-full py-3 text-lg mt-4"
                        disabled={loading}
                    >
                        {loading ? <Loader2 className="animate-spin" /> : <LogIn size={20} />}
                        {loading ? 'Ingresando...' : 'Ingresar'}
                    </button>
                </form>

                <div className="mt-8 pt-6 border-t border-white/10 text-center">
                    <p className="text-white/40 text-xs">
                        © 2026 Faunagua - SICAM
                    </p>
                </div>
            </motion.div>
        </div>
    );
}
