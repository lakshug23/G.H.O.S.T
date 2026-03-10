import React, { useEffect, useRef } from 'react';
import { X, Trash2 } from 'lucide-react';

interface TerminalLog {
  timestamp: string;
  module?: string;
  message: string;
  type: 'event' | 'module' | 'error' | 'complete' | 'log';
}

interface TerminalProps {
  logs: TerminalLog[];
  isOpen: boolean;
  onToggle: () => void;
  onClear: () => void;
}

const Terminal: React.FC<TerminalProps> = ({ logs, isOpen, onToggle, onClear }) => {
  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const getLogColor = (type: TerminalLog['type']) => {
    switch (type) {
      case 'event':
        return 'text-blue-400';
      case 'module':
        return 'text-cyan-400';
      case 'error':
        return 'text-red-400';
      case 'complete':
        return 'text-green-400';
      case 'log':
        return 'text-gray-300';
      default:
        return 'text-gray-300';
    }
  };

  const getLogPrefix = (type: TerminalLog['type']) => {
    switch (type) {
      case 'event':
        return '[EVENT]';
      case 'module':
        return '[MODULE]';
      case 'error':
        return '[ERROR]';
      case 'complete':
        return '[✓]';
      case 'log':
        return '[LOG]';
      default:
        return '[LOG]';
    }
  };

  const formatTimestamp = (timestamp: string) => {
    // If timestamp contains time like "05:34:18", use it directly
    if (timestamp.match(/\d{2}:\d{2}:\d{2}/)) {
      return timestamp;
    }
    // Otherwise, extract time from ISO string
    try {
      const date = new Date(timestamp);
      return date.toLocaleTimeString();
    } catch {
      return timestamp;
    }
  };

  return (
    <div
      className={`fixed right-0 top-0 bottom-0 w-96 bg-slate-900 border-l border-slate-700 transition-all duration-300 flex flex-col z-50 ${
        isOpen ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      {/* Header */}
      <div className="bg-slate-800 border-b border-slate-700 px-4 py-3 flex justify-between items-center">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
          <h3 className="text-sm font-bold text-slate-200 uppercase tracking-widest">Backend Stream</h3>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onClear}
            className="p-1.5 rounded hover:bg-slate-700 transition-colors text-slate-400 hover:text-slate-200"
            title="Clear logs"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={onToggle}
            className="p-1.5 rounded hover:bg-slate-700 transition-colors text-slate-400 hover:text-slate-200"
            title="Close terminal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Log Container */}
      <div className="flex-1 overflow-y-auto bg-slate-900 px-4 py-3 font-mono text-xs space-y-0.5">
        {logs.length === 0 ? (
          <div className="text-slate-500 italic">Waiting for events...</div>
        ) : (
          logs.map((log, idx) => (
            <div key={idx} className={`${getLogColor(log.type)} whitespace-pre-wrap break-words`}>
              <span className="text-slate-500">[{formatTimestamp(log.timestamp)}]</span>
              {log.type === 'log' ? (
                <span> {log.message}</span>
              ) : (
                <>
                  {' '}
                  <span className="font-bold">{getLogPrefix(log.type)}</span>
                  {log.module && <span className="text-purple-400"> [{log.module}]</span>}
                  {' '}
                  <span>{log.message}</span>
                </>
              )}
            </div>
          ))
        )}
        <div ref={terminalEndRef} />
      </div>

      {/* Footer */}
      <div className="bg-slate-800 border-t border-slate-700 px-4 py-2 text-xs text-slate-500">
        {logs.length} events • Live streaming
      </div>
    </div>
  );
};

export default Terminal;

