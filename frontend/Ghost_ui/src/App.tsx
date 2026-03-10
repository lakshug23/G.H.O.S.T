import React, { useState, useEffect, useRef } from 'react';
import { Database, TrendingDown, Clock, ShieldAlert, BrainCircuit, CheckCircle, AlertTriangle, X, Code, Terminal as TerminalIcon, Plus } from 'lucide-react';
import Terminal from './components/Terminal';
import Toast from './components/Toast';
import ScenarioInput, { ScenarioFormData } from './pages/ScenarioInput';

interface TraceModule {
  module: string;
  title: string;
  params: string;
  details: string;
  decision?: string;
}

interface TerminalLog {
  timestamp: string;
  module?: string;
  message: string;
  type: 'event' | 'module' | 'error' | 'complete' | 'log';
}

type PageView = 'dashboard' | 'scenario-input';

const App: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<PageView>('dashboard');
  const [activeScenario, setActiveScenario] = useState<number | null>(null);
  const [traceData, setTraceData] = useState<TraceModule[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [step, setStep] = useState<number>(0);
  
  // NEW: State to manage which popups are currently open
  const [openPopups, setOpenPopups] = useState<Record<number, boolean>>({});
  const [showApiPopup, setShowApiPopup] = useState(false);
  
  // NEW: Terminal panel state
  const [showTerminal, setShowTerminal] = useState(false);
  const [terminalLogs, setTerminalLogs] = useState<TerminalLog[]>([]);
  const [notificationToast, setNotificationToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const terminalQueueRef = useRef<TerminalLog[]>([]);
  const terminalTimerRef = useRef<number | null>(null);

  const showNotificationToast = (notification: any) => {
    if (!notification) {
      return;
    }

    const channel = notification?.api_response?.channel || (notification.call_id ? 'phone' : 'message');
    const status = notification?.status || (notification?.success ? 'success' : 'failed');
    const apiMessage = notification?.api_response?.message;
    const fallbackMessage = `Notification (${channel}) ${notification?.success ? 'completed' : 'failed'}: ${status}`;

    setNotificationToast({
      message: apiMessage || fallbackMessage,
      type: notification?.success ? 'success' : 'error'
    });
  };

  const processTerminalQueue = () => {
    if (terminalQueueRef.current.length === 0) {
      terminalTimerRef.current = null;
      return;
    }

    const nextLog = terminalQueueRef.current.shift();
    if (nextLog) {
      setTerminalLogs((prev) => [...prev, nextLog]);
    }

    terminalTimerRef.current = window.setTimeout(processTerminalQueue, 350);
  };

  const enqueueTerminalLog = (log: TerminalLog) => {
    terminalQueueRef.current.push(log);
    if (terminalTimerRef.current === null) {
      processTerminalQueue();
    }
  };

  const resetTerminalStream = () => {
    terminalQueueRef.current = [];
    if (terminalTimerRef.current !== null) {
      clearTimeout(terminalTimerRef.current);
      terminalTimerRef.current = null;
    }
    setTerminalLogs([]);
  };

  const handleApiClick = () => {
    setShowApiPopup(true);
    setTimeout(() => setShowApiPopup(false), 5000); // Auto-hides after 5 seconds
  };

  const handleProcessScenario = (scenarioData: ScenarioFormData) => {
    setCurrentPage('dashboard');
    setShowTerminal(true);
    setStep(0);
    setOpenPopups({});
    setTraceData(null);
    resetTerminalStream();
    setLoading(true);

    const params = new URLSearchParams({
      event_type: scenarioData.event_type,
      severity: scenarioData.severity,
      delay_hours: String(scenarioData.delay_hours),
      tier: scenarioData.tier,
      ltv_score: String(scenarioData.ltv_score),
      tenure_months: String(scenarioData.tenure_months),
      communication_preference: scenarioData.communication_preference,
      past_issues: String(scenarioData.past_issues),
      template_name: scenarioData.template_name
    });

    if (scenarioData.customer_name) {
      params.append('customer_name', scenarioData.customer_name);
    }
    if (scenarioData.customer_email) {
      params.append('customer_email', scenarioData.customer_email);
    }
    if (scenarioData.order_id) {
      params.append('order_id', scenarioData.order_id);
    }

    // Add phone number if communication preference is phone
    if (scenarioData.communication_preference === 'phone' && scenarioData.phone_number) {
      params.append('phone_number', scenarioData.phone_number);
    }

    const eventSource = new EventSource(`http://localhost:5001/api/scenarios/process-stream?${params.toString()}`);
    const collectedTrace: TraceModule[] = [];

    eventSource.addEventListener('start', () => {
      enqueueTerminalLog({
        timestamp: new Date().toISOString(),
        message: 'Custom scenario pipeline started',
        type: 'event'
      });
    });

    eventSource.addEventListener('log', (event: Event) => {
      const customEvent = event as MessageEvent;
      try {
        const data = JSON.parse(customEvent.data);
        enqueueTerminalLog({
          timestamp: data.timestamp || new Date().toISOString(),
          message: data.message,
          type: 'log'
        });
      } catch (error) {
        console.error('Failed to parse log event', error);
      }
    });

    eventSource.addEventListener('module_complete', (event: Event) => {
      const customEvent = event as MessageEvent;
      try {
        const data = JSON.parse(customEvent.data);
        const module = data.module || 'Unknown';
        const inputs = data.inputs || {};
        const outputs = data.outputs || {};

        collectedTrace.push({
          module,
          title: `${module} Stage`,
          params: JSON.stringify(inputs),
          details: JSON.stringify(outputs)
        });
      } catch (error) {
        console.error('Failed to parse custom module_complete event', error);
      }
    });

    eventSource.addEventListener('decision_complete', (event: Event) => {
      const customEvent = event as MessageEvent;
      const data = JSON.parse(customEvent.data);

      if (collectedTrace.length > 0) {
        const last = collectedTrace[collectedTrace.length - 1];
        last.decision = (data.final_decision || 'email').toString().toUpperCase();
      }

      setTraceData([...collectedTrace]);
      setTimeout(() => setStep(1), 300);

      enqueueTerminalLog({
        timestamp: new Date().toISOString(),
        message: `Decision: ${data.final_decision} (${data.decision_path})`,
        type: 'complete'
      });

      showNotificationToast(data.notification);

      setLoading(false);
      eventSource.close();
    });

    eventSource.addEventListener('error', (event: Event) => {
      const customEvent = event as MessageEvent;
      try {
        const data = customEvent.data ? JSON.parse(customEvent.data) : {};
        enqueueTerminalLog({
          timestamp: new Date().toISOString(),
          message: data.error || 'Unknown error',
          type: 'error'
        });
      } catch (error) {
        console.error('Error event parse failed', error);
      }

      setLoading(false);
      eventSource.close();
    });
  };

  const runSimulation = async (scenarioId: number, communicationPreference: 'message' | 'email' | 'phone') => {
    setStep(0); 
    setOpenPopups({}); // Reset all popups
    setTraceData(null);
    resetTerminalStream(); // Clear previous logs and queue
    setActiveScenario(scenarioId); 
    setLoading(true);

    // Start SSE connection for live logs
    const streamParams = new URLSearchParams({
      scenario_id: String(scenarioId),
      communication_preference: communicationPreference
    });
    
    // Add phone number if communication preference is phone
    if (communicationPreference === 'phone') {
      streamParams.append('phone_number', '+917418838282');
    }
    
    const eventSource = new EventSource(`http://localhost:5001/api/simulate-scenario-stream?${streamParams.toString()}`);
    
    eventSource.addEventListener('start', () => {
      enqueueTerminalLog({
        timestamp: new Date().toISOString(),
        message: 'Pipeline execution started',
        type: 'event'
      });
    });

    eventSource.addEventListener('log', (event: Event) => {
      const customEvent = event as MessageEvent;
      try {
        const data = JSON.parse(customEvent.data);
        enqueueTerminalLog({
          timestamp: data.timestamp || new Date().toISOString(),
          message: data.message,
          type: 'log'
        });
      } catch (e) {
        console.error('Failed to parse log event', e);
      }
    });

    eventSource.addEventListener('module_complete', (event: Event) => {
      const customEvent = event as any;
      try {
        const data = JSON.parse(customEvent.data);
        const module = data.module || 'Unknown';
        const inputs = data.inputs || {};
        const outputs = data.outputs || {};

        const inputsStr = Object.entries(inputs)
          .map(([key, val]) => `${key}: ${typeof val === 'object' ? JSON.stringify(val) : val}`)
          .join(', ');
        const outputsStr = Object.entries(outputs)
          .map(([key, val]) => `${key}: ${typeof val === 'object' ? JSON.stringify(val) : val}`)
          .join(', ');

        enqueueTerminalLog({
          timestamp: new Date().toISOString(),
          message: `[${module}]`,
          type: 'log'
        });
        enqueueTerminalLog({
          timestamp: new Date().toISOString(),
          message: `Input: ${inputsStr || 'N/A'}`,
          type: 'log'
        });
        enqueueTerminalLog({
          timestamp: new Date().toISOString(),
          message: `Output: ${outputsStr || 'N/A'}`,
          type: 'log'
        });
      } catch (e) {
        console.error('Failed to parse module_complete event', e);
      }
    });

    eventSource.addEventListener('decision_complete', (event: Event) => {
      const customEvent = event as any;
      const data = JSON.parse(customEvent.data);
      enqueueTerminalLog({
        timestamp: new Date().toISOString(),
        message: `Decision: ${data.final_decision} (${data.decision_path})`,
        type: 'complete'
      });
      showNotificationToast(data.notification);
      eventSource.close();
    });

    eventSource.addEventListener('error', (event: Event) => {
      const customEvent = event as any;
      try {
        const data = JSON.parse(customEvent.data);
        enqueueTerminalLog({
          timestamp: new Date().toISOString(),
          message: data.error || 'Unknown error',
          type: 'error'
        });
      } catch (e) {
        console.error('Error event parse failed', e);
      }
      eventSource.close();
    });

    // Fetch main simulation data (JSON response)
    try {
      const requestBody: any = { scenario_id: scenarioId, communication_preference: communicationPreference };
      if (communicationPreference === 'phone') {
        requestBody.phone_number = '+917418838282';
      }
      
      const response = await fetch('http://localhost:5001/api/simulate-scenario', {
        method: 'POST', 
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody)
      });
      const data = await response.json();
      setTraceData(data.trace);
      setTimeout(() => setStep(1), 300);
    } catch (error) { 
      console.error(error);
      enqueueTerminalLog({
        timestamp: new Date().toISOString(),
        message: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
        type: 'error'
      });
    }
    setLoading(false);
  };

  useEffect(() => {
    return () => {
      if (terminalTimerRef.current !== null) {
        clearTimeout(terminalTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (step > 0 && step <= 5 && traceData) {
      // Auto-open the popup for the current active module
      setOpenPopups(prev => ({ ...prev, [step - 1]: true }));
      
      const timer = setTimeout(() => setStep(prev => prev + 1), 2500);
      return () => clearTimeout(timer);
    }
  }, [step, traceData]);

  const scenarios = [
    { id: 1, title: 'Standard Incident', desc: 'High LTV, Normal Velocity' },
    { id: 2, title: 'Systemic Crisis', desc: 'Blizzard: 10k Packages Delayed' },
    { id: 3, title: 'Fraud Suspicion', desc: 'Low LTV, High Return Rate Anomaly' }
  ];

  const modulesConfig = [
    { id: 0, icon: Database },     // Ingestion
    { id: 1, icon: TrendingDown }, // Volatility
    { id: 2, icon: Clock },        // Fatigue
    { id: 3, icon: ShieldAlert },  // Governance
    { id: 4, icon: BrainCircuit }  // S-Learner
  ];

  // Toggles the popup open/close state when clicking the module card
  const togglePopup = (index: number) => {
    setOpenPopups(prev => ({ ...prev, [index]: !prev[index] }));
  };

  const closePopup = (index: number, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenPopups(prev => ({ ...prev, [index]: false }));
  };

  const Node = ({ index }: { index: number }) => {
    const mod = modulesConfig[index];
    const data = traceData ? traceData[index] : null;
    const isActive = step === index + 1;
    const isPassed = step > index + 1;
    const isOpen = openPopups[index] && data;
    const Icon = mod.icon;

    return (
      <div className="relative flex flex-col items-center w-64 shrink-0 z-30">
        {/* Module Card - Now an interactive button */}
        <button 
          onClick={() => data && togglePopup(index)}
          disabled={!data}
          className={`w-full p-5 bg-white rounded-xl border-2 flex flex-col items-center text-center transition-all duration-500 z-10 focus:outline-none ${
          isActive ? 'border-[#008FD3] shadow-[0_0_30px_rgba(0,143,211,0.3)] scale-110 cursor-pointer' :
          isPassed ? 'border-[#008FD3] shadow-md hover:shadow-lg hover:bg-slate-50 cursor-pointer' : 'border-slate-200 opacity-60 grayscale cursor-not-allowed'
        }`}>
          <Icon className={`w-10 h-10 mb-3 ${isActive || isPassed ? 'text-[#008FD3]' : 'text-slate-300'}`} />
          <h3 className="text-[13px] font-extrabold uppercase tracking-wide text-slate-800 leading-tight">
            {data ? data.module : 'Pending Module'}
          </h3>
          <p className="text-[11px] text-slate-500 mt-1 font-medium">{data ? data.title : 'Awaiting Data...'}</p>
        </button>

        {/* Floating Data Popup - Now drops directly below and centers */}
        {data && (
          <div className={`absolute top-[115%] left-1/2 -translate-x-1/2 w-96 max-w-[90vw] bg-white/95 backdrop-blur-md rounded-xl shadow-[0_20px_50px_-12px_rgba(0,0,0,0.3)] border border-slate-200 transition-all duration-500 z-[100] ${isOpen ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 -translate-y-4 pointer-events-none'}`}>
            <div className={`p-3 text-white rounded-t-xl flex justify-between items-center ${index === 4 ? 'bg-emerald-600' : 'bg-[#008FD3]'}`}>
              <span className="text-xs font-bold tracking-widest flex items-center gap-2">
                {isActive && <span className="flex h-2 w-2 relative"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-white opacity-75"></span><span className="relative inline-flex rounded-full h-2 w-2 bg-white"></span></span>}
                SYSTEM READOUT
              </span>
              <button onClick={(e) => closePopup(index, e)} className="hover:bg-black/20 p-1 rounded transition-colors"><X className="w-4 h-4"/></button>
            </div>
            <div className="p-5 text-xs text-left max-h-[600px] overflow-y-auto">
              <p className="font-bold text-slate-800 mb-1 border-b border-slate-100 pb-1 uppercase tracking-wider text-[10px]">Context / Parameters</p>
              <p className="text-slate-500 mb-4 italic font-medium break-words">{data.params}</p>
              <p className="font-bold text-slate-800 mb-1 border-b border-slate-100 pb-1 uppercase tracking-wider text-[10px]">Execution Output</p>
              <pre className="font-mono text-slate-700 whitespace-pre-wrap break-words leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-100 max-h-64 overflow-y-auto text-[10px]">{data.details}</pre>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-screen font-sans flex flex-col text-slate-800 overflow-hidden bg-slate-50 relative">
      {currentPage === 'scenario-input' ? (
        // Scenario Input Page
        <>
          <div className="absolute inset-0 z-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '24px 24px' }}></div>
          <header className="bg-[#008FD3] text-white px-8 py-4 flex justify-between items-center shadow-lg relative z-[60]">
            <div className="flex items-center gap-5">
              <div className="bg-white p-2.5 rounded shadow-sm">
                <img src="https://upload.wikimedia.org/wikipedia/commons/5/59/SAP_2011_logo.svg" alt="SAP" className="h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight leading-tight">G.H.O.S.T.</h1>
                <p className="text-sky-100 text-[11px] font-bold uppercase tracking-widest">Global Heuristic Optimizer for Statistical Triage</p>
              </div>
            </div>
            <button
              onClick={() => setCurrentPage('dashboard')}
              className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white rounded-lg transition-colors text-sm font-medium"
            >
              Back to Dashboard
            </button>
          </header>
          <ScenarioInput onProcessScenario={handleProcessScenario} initialScenarioId={activeScenario} />
        </>
      ) : (
        // Main Dashboard Page
        <>
          <div className="absolute inset-0 z-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(#000 1px, transparent 1px)', backgroundSize: '24px 24px' }}></div>

          <header className="bg-[#008FD3] text-white px-8 py-4 flex justify-between items-center shadow-lg relative z-[60]">
            <div className="flex items-center gap-5">
              <div className="bg-white p-2.5 rounded shadow-sm">
                <img src="https://upload.wikimedia.org/wikipedia/commons/5/59/SAP_2011_logo.svg" alt="SAP" className="h-6" />
              </div>
              <div>
                <h1 className="text-2xl font-bold tracking-tight leading-tight">G.H.O.S.T.</h1>
                <p className="text-sky-100 text-[11px] font-bold uppercase tracking-widest"> Global Heuristic Optimizer for Statistical Triage</p>
              </div>
            </div>
            <div className="flex items-center gap-4 relative">
              {/* Scenario Builder Button */}
              <button
                onClick={() => setCurrentPage('scenario-input')}
                className="flex items-center gap-2 px-4 py-2 rounded-full border bg-white/10 hover:bg-white/20 border-white/20 backdrop-blur-md text-sm font-semibold tracking-wide transition-colors"
                title="Create custom scenario"
              >
                <Plus className="w-4 h-4" /> Scenario Builder
              </button>

              {/* Terminal Button */}
              <button 
                onClick={() => setShowTerminal(!showTerminal)} 
                className={`flex items-center gap-2 px-4 py-2 rounded-full border backdrop-blur-md text-sm font-semibold tracking-wide transition-colors ${
                  showTerminal 
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-100 hover:bg-emerald-500/40' 
                    : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                }`}
                title="Toggle backend terminal"
              >
                <TerminalIcon className="w-4 h-4" /> Terminal
              </button>

              {/* API Button */}
              <button onClick={handleApiClick} className="flex items-center gap-2 bg-white/10 hover:bg-white/20 transition-colors px-4 py-2 rounded-full border border-white/20 backdrop-blur-md text-sm font-semibold tracking-wide">
                <Code className="w-4 h-4" /> API
              </button>

              {/* Simple API Popup */}
              {showApiPopup && (
                <div className="absolute top-[120%] right-0 w-80 bg-slate-800 text-white p-4 rounded-xl shadow-2xl border border-slate-700 z-[100]">
                  <div className="flex justify-between items-center mb-2 border-b border-slate-600 pb-2">
                     <span className="text-emerald-400 font-bold text-xs flex items-center gap-2"><CheckCircle className="w-4 h-4" /> API Link Copied!</span>
                     <button onClick={() => setShowApiPopup(false)}><X className="w-4 h-4 text-slate-400 hover:text-white" /></button>
                  </div>
                  <p className="text-[10px] text-slate-400 mb-2 uppercase tracking-wider">Sample JSON Payload</p>
                  <pre className="text-[11px] font-mono bg-slate-900 p-3 rounded-lg overflow-x-auto text-sky-300 leading-relaxed border border-slate-700">
{`{
  "endpoint": "/api/v1/simulate",
  "method": "POST",
  "payload": {
    "scenario_id": 1,
    "user_tier": "Enterprise",
    "friction_score": 75.5
  }
}`}
                  </pre>
                </div>
              )}

              {/* Existing Status Badge */}
              <div className="flex items-center gap-3 bg-black/20 px-5 py-2 rounded-full border border-white/20 backdrop-blur-md">
                <div className={`w-2.5 h-2.5 rounded-full ${activeScenario === 2 ? 'bg-amber-400 animate-pulse shadow-[0_0_10px_#fbbf24]' : 'bg-emerald-400 shadow-[0_0_10px_#34d399]'}`}></div>
                <span className="text-sm font-semibold tracking-wide">
                  {activeScenario === 2 ? 'SYSTEM VOLATILITY DETECTED' : 'SYSTEM NOMINAL'}
                </span>
              </div>
            </div>
          </header>

          <div className="flex flex-1 overflow-hidden relative z-10">
            <aside className="w-[340px] bg-white border-r border-slate-200 shadow-xl flex flex-col shrink-0 z-40 relative">
              <div className="p-6">
                <h2 className="text-xs font-black text-slate-400 uppercase tracking-widest mb-6 border-b border-slate-100 pb-3">Select Live Scenario</h2>
                <div className="space-y-4">
                  {scenarios.map((s) => (
                    <button key={s.id} onClick={() => runSimulation(s.id, 'message')}
                      className={`w-full text-left p-4 rounded-xl transition-all duration-300 border-2 ${
                        activeScenario === s.id ? 'border-[#008FD3] bg-[#EBF8FF] shadow-md transform scale-[1.02]' : 'border-transparent border-slate-100 bg-slate-50 hover:bg-slate-100'
                      }`}>
                      <div className="flex justify-between items-center mb-1">
                        <h3 className={`font-bold text-sm ${activeScenario === s.id ? 'text-[#008FD3]' : 'text-slate-800'}`}>{s.title}</h3>
                        {s.id === 2 && <AlertTriangle className="w-4 h-4 text-amber-500" />}
                      </div>
                      <p className="text-xs text-slate-500 font-medium leading-relaxed">{s.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </aside>

            <main className="flex-1 overflow-y-auto relative p-12 flex flex-col items-center">
              {!traceData && !loading && (
                 <div className="m-auto flex flex-col items-center justify-center text-slate-400 opacity-60">
                   <Database className="w-20 h-20 mb-6" />
                   <p className="text-xl font-bold tracking-tight">System on Standby</p>
                 </div>
              )}
              
              {loading && (
                <div className="m-auto flex flex-col items-center">
                  <div className="animate-spin rounded-full h-14 w-14 border-4 border-slate-200 border-b-[#008FD3]"></div>
                  <p className="mt-4 text-[#008FD3] font-bold uppercase text-xs animate-pulse">Engaging AI...</p>
                </div>
              )}

              {traceData && (
                <div className="w-full max-w-4xl mx-auto flex flex-col pt-8 pb-40 relative">
                  
                  {/* Row 1 */}
                  <div className="flex w-full items-center justify-between z-10 relative">
                     <Node index={0} /> 
                     <div className="flex-1 h-1.5 bg-slate-200 mx-4 relative rounded-full overflow-hidden">
                         <div className={`absolute inset-y-0 left-0 bg-[#008FD3] transition-all duration-1000 ${step > 1 ? 'w-full' : 'w-0'}`}></div>
                     </div>
                     <Node index={1} />
                  </div>

                  {/* Vertical Conduit 1: Massively extended height (20rem / 320px) to guarantee popup space */}
                  <div className="flex w-full justify-end px-[8rem] py-2 z-0">
                     <div className="w-1.5 h-[20rem] bg-slate-200 relative rounded-full overflow-hidden">
                         <div className={`absolute inset-x-0 top-0 bg-[#008FD3] transition-all duration-1000 ${step > 2 ? 'h-full' : 'h-0'}`}></div>
                     </div>
                  </div>

                  {/* Row 2 */}
                  <div className="flex w-full items-center justify-between flex-row-reverse z-10 relative">
                     <Node index={2} />
                     <div className="flex-1 h-1.5 bg-slate-200 mx-4 relative rounded-full overflow-hidden">
                         <div className={`absolute inset-y-0 right-0 bg-[#008FD3] transition-all duration-1000 ${step > 3 ? 'w-full' : 'w-0'}`}></div>
                     </div>
                     <Node index={3} />
                  </div>

                  {/* Vertical Conduit 2: Massively extended height to guarantee popup space */}
                  <div className="flex w-full justify-center py-2 z-0">
                     <div className="w-1.5 h-[20rem] bg-slate-200 relative rounded-full overflow-hidden">
                         <div className={`absolute inset-x-0 top-0 bg-[#008FD3] transition-all duration-1000 ${step > 4 ? 'h-full' : 'h-0'}`}></div>
                     </div>
                  </div>

                  {/* S-Learner Row */}
                  <div className="flex w-full justify-center z-10 relative">
                      <Node index={4} />
                  </div>

                  {/* Result Bar - Pushed down to clear the final popup */}
                  <div className={`mt-[22rem] w-full transition-all duration-1000 ${step >= 6 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-12'}`}>
                    {traceData[4]?.decision && (
                      <div className="bg-gradient-to-r from-[#008FD3] to-[#005f9e] rounded-2xl shadow-[0_20px_50px_rgba(0,143,211,0.4)] border border-sky-300 text-white p-10 flex flex-col md:flex-row items-center justify-between relative overflow-hidden group">
                        <div className="absolute inset-0 translate-x-[-100%] group-hover:animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/10 to-transparent skew-x-12"></div>
                        <div className="relative z-10">
                          <p className="text-sky-200 font-bold uppercase tracking-widest text-xs mb-3 flex items-center gap-2">
                            <CheckCircle className="w-5 h-5 text-emerald-400" /> Action Prescribed & Authorized
                          </p>
                          <h2 className="text-5xl font-black tracking-tight">{traceData[4].decision}</h2>
                        </div>
                        <div className="text-right border-l-2 border-sky-400/30 pl-8 relative z-10">
                             <p className="text-sky-200 text-[10px] uppercase font-bold mb-2">Execution Engine Status</p>
                             <div className="flex items-center gap-3 bg-black/20 px-5 py-3 rounded-lg border border-white/10">
                                <Database className="w-5 h-5 text-emerald-400" />
                                <span className="font-mono text-lg font-bold">AUTO-DISPATCHED</span>
                             </div>
                         </div>
                       </div>
                    )}
                  </div>
                </div>
              )}
             </main>
          </div>

          {/* Terminal Panel */}
          <Terminal 
            logs={terminalLogs} 
            isOpen={showTerminal} 
            onToggle={() => setShowTerminal(!showTerminal)}
            onClear={resetTerminalStream}
          />

          {notificationToast && (
            <Toast
              message={notificationToast.message}
              type={notificationToast.type}
              onClose={() => setNotificationToast(null)}
            />
          )}

          <style>{`@keyframes shimmer { 100% { transform: translateX(200%); } }`}</style>
        </>
      )}
    </div>
  );
};

export default App;