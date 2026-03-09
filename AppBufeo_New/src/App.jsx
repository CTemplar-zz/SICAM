import React, { useState, useEffect } from 'react'
import Login from './Login'
import SightingForm from './SightingForm'
import MapView from './MapView'
import { supabase } from './supabase'

function App() {
  const [session, setSession] = useState(null)
  const [view, setView] = useState('menu') // 'menu', 'sighting', 'map'

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session)
    })

    return () => subscription.unsubscribe()
  }, [])

  if (!session) {
    return <Login onLogin={(user) => setSession({ user })} />
  }

  if (view === 'sighting') {
    return (
      <SightingForm
        user={session.user}
        onBack={() => setView('menu')}
        onViewMap={() => setView('map')}
      />
    )
  }

  if (view === 'map') {
    return <MapView onBack={() => setView('sighting')} />
  }

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
      <div className="glass p-8 rounded-3xl max-w-lg w-full text-center">
        <h1 className="text-3xl font-bold gradient-text mb-4">¡Bienvenido!</h1>
        <p className="text-white/80 mb-6 font-medium">
          Haz iniciado sesión como <span className="text-primary">{session.user.email}</span>
        </p>
        <div className="grid grid-cols-2 gap-4">
          <div
            onClick={() => setView('sighting')}
            className="p-4 bg-white/5 rounded-2xl border border-white/10 hover:bg-white/10 cursor-pointer transition-colors"
          >
            <img src="/src/assets/assets_images_starttrip.png" className="w-12 h-12 mx-auto mb-2" />
            <p className="text-xs uppercase tracking-wider text-white/60">Iniciar Viaje</p>
          </div>
          <div
            onClick={() => setView('map')}
            className="p-4 bg-white/5 rounded-2xl border border-white/10 hover:bg-white/10 cursor-pointer transition-colors"
          >
            <img src="/src/assets/assets_images_viewrecords.png" className="w-12 h-12 mx-auto mb-2" />
            <p className="text-xs uppercase tracking-wider text-white/60">Ver Registros</p>
          </div>
        </div>
        <button
          onClick={() => supabase.auth.signOut()}
          className="mt-8 text-white/60 hover:text-white text-sm"
        >
          Cerrar Sesión
        </button>
      </div>
    </div>
  )
}

export default App
