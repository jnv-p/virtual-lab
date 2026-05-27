import React, { useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, ReferenceLine } from 'recharts';
import './App.css';
import SaveLoadModal from './SaveLoadModal';
import { saveTemplate } from './api';
import PhysicsCanvas from './PhysicsCanvas';

function App() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [bodyCount, setBodyCount] = useState(0); 
  const [boxBounciness, setBoxBounciness] = useState(0.6);
  const [telemetryHeight, setTelemetryHeight] = useState(0);
  
  const [kp, setKp] = useState(0.05);
  const [ki, setKi] = useState(0.001); 
  const [kd, setKd] = useState(0.1);
  const [targetAlt, setTargetAlt] = useState(200);
  
  const [disturbanceTrigger, setDisturbanceTrigger] = useState(0);
  
  // NEW: Toolbox State
  const [activeTool, setActiveTool] = useState('spawn'); // 'spawn' or 'spring'

  const [data, setData] = useState([]); 

  const handleSave = async (name, desc, tags) => {
    const uniqueSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now();
    const templateData = { name, description: desc, tags: typeof tags === 'string' ? tags.split(',') : tags, slug: uniqueSlug };
    return await saveTemplate(templateData);
  };

  const handleTelemetry = (height) => {
    setTelemetryHeight(height);
    setData(prev => [...prev.slice(-60), { time: prev.length, height: parseFloat(height) }]);
  };

  const handleWindGust = () => {
    setDisturbanceTrigger(prev => prev + 1);
  };

  return (
    <div className="App" style={{ background: '#00040A', minHeight: '100vh', color: '#00F5FF', fontFamily: '"Courier New", Courier, monospace' }}>
      
      <header style={{ padding: '15px 30px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #00F5FF', background: '#010A15', boxShadow: '0 4px 20px rgba(0, 245, 255, 0.1)' }}>
        <h1 style={{ margin: 0, fontSize: '24px', letterSpacing: '0.3em', textShadow: '0 0 10px #00F5FF' }}>SYS-LAB_v2.1</h1>
        
        {/* TOOLBOX UI */}
        <div style={{ display: 'flex', gap: '15px' }}>
          <button 
            onClick={() => setActiveTool('spawn')} 
            style={{ background: activeTool === 'spawn' ? 'rgba(0, 245, 255, 0.3)' : 'transparent', border: '1px solid #00F5FF', color: '#00F5FF', padding: '8px 15px', cursor: 'pointer', fontWeight: 'bold' }}>
            [ + SPAWN BLOCK ]
          </button>
          <button 
            onClick={() => setActiveTool('spring')} 
            style={{ background: activeTool === 'spring' ? 'rgba(255, 0, 85, 0.3)' : 'transparent', border: '1px solid #FF0055', color: '#FF0055', padding: '8px 15px', cursor: 'pointer', fontWeight: 'bold' }}>
            [ 🔗 CONNECT SPRING ]
          </button>
        </div>

        <button onClick={() => setIsModalOpen(true)} style={{ background: 'rgba(0, 245, 255, 0.1)', border: '1px solid #00F5FF', color: '#00F5FF', padding: '8px 20px', cursor: 'pointer', fontWeight: 'bold' }}>
          DATABASE
        </button>
      </header>

      <div style={{ display: 'flex', justifyContent: 'center', padding: '30px' }}>
        
        {/* LEFT SIDEBAR: EXPERIMENT DECK */}
        <div style={{ width: '240px', background: '#010A15', padding: '20px', borderRadius: '4px', border: '1px solid rgba(0, 245, 255, 0.3)', marginRight: '30px', height: 'fit-content' }}>
          
          <h4 style={{ fontSize: '12px', letterSpacing: '0.2em', marginBottom: '20px', color: '#FFFFFF' }}>[ CONTROLS ]</h4>
          
          <label style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between' }}><span>TARGET ALT</span> <span>{targetAlt}px</span></label>
          <input type="range" min="50" max="350" step="10" value={targetAlt} onChange={(e) => setTargetAlt(parseInt(e.target.value))} style={{ width: '100%', marginBottom: '20px', accentColor: '#00F5FF' }} />

          <label style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between' }}><span>KP (PROP)</span> <span>{kp}</span></label>
          <input type="range" min="0.01" max="0.2" step="0.01" value={kp} onChange={(e) => setKp(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '20px', accentColor: '#00F5FF' }} />

          <label style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between', color: '#FF0055' }}><span>KI (INT)</span> <span>{ki}</span></label>
          <input type="range" min="0.000" max="0.01" step="0.001" value={ki} onChange={(e) => setKi(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '20px', accentColor: '#FF0055' }} />

          <label style={{ fontSize: '10px', display: 'flex', justifyContent: 'space-between' }}><span>KD (DERIV)</span> <span>{kd}</span></label>
          <input type="range" min="0.01" max="0.5" step="0.01" value={kd} onChange={(e) => setKd(parseFloat(e.target.value))} style={{ width: '100%', marginBottom: '20px', accentColor: '#00F5FF' }} />
          
          <button onClick={handleWindGust} style={{ width: '100%', padding: '10px', marginTop: '10px', background: 'transparent', border: '1px dashed #FF0055', color: '#FF0055', cursor: 'pointer', fontSize: '12px', letterSpacing: '0.1em' }}>
            ⚠ INJECT DISTURBANCE
          </button>

          <div style={{ marginTop: '30px', borderTop: '1px solid rgba(0, 245, 255, 0.3)', paddingTop: '15px' }}>
            <h4 style={{ fontSize: '10px', letterSpacing: '0.2em', color: '#FFFFFF' }}>[ TELEMETRY ]</h4>
            <div style={{ fontSize: '24px', textShadow: '0 0 8px #00F5FF', marginTop: '5px' }}>{telemetryHeight}</div>
          </div>
        </div>

        {/* RIGHT AREA: VISUALIZATION SUITE */}
        <main style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          
          <PhysicsCanvas 
            onUpdateBodyCount={setBodyCount} 
            restitution={boxBounciness} 
            onUpdateTelemetry={handleTelemetry}
            kp={kp} ki={ki} kd={kd}
            targetAlt={targetAlt}
            disturbanceTrigger={disturbanceTrigger}
            activeTool={activeTool} 
          />
          
         {/* Oscilloscope */}
          <div style={{ width: '600px', height: '200px', marginTop: '20px', background: '#010A15', padding: '15px', borderRadius: '4px', border: '1px solid rgba(0, 245, 255, 0.3)', boxSizing: 'border-box' }}>
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="2 4" stroke="#0D2E4A" vertical={false} />
                <XAxis dataKey="time" hide />
                <YAxis domain={[0, 400]} stroke="#00F5FF" tick={{ fontSize: 10, fill: '#00F5FF' }} width={35} axisLine={false} tickLine={false} />
                <ReferenceLine y={targetAlt} stroke="#FF0055" strokeDasharray="3 3" />
                <Line type="monotone" dataKey="height" stroke="#00F5FF" strokeWidth={2} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

        </main> {/* FIX 1: Closed the main tag here */}
        
      </div> {/* FIX 2: Closed the flex container wrapping the sidebar and main area */}

      <SaveLoadModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} serverUrl="http://localhost:3002" bodyCount={bodyCount} onSave={handleSave} />
    </div>
  );
}

export default App;