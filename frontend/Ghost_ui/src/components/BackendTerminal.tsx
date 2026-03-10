import React, { useEffect, useRef } from 'react';
import { X, Copy, Trash2 } from 'lucide-react';

export interface TerminalLineProps {
  timestamp: string;
  text: string;
  type: 'event' | 'module' | 'output' | 'complete' | 'error' | 'decision' | 'input';
  color?: string;
}

interface BackendTerminalProps {
  isOpen: boolean;
  onClose: () => void;
  lines: TerminalLineProps[];
  isLive?: boolean;
}

const BackendTerminal: React.FC<BackendTerminalProps> = ({
  isOpen,
  onClose,
  lines,
  isLive = false
}) => {
  const terminalEndRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLPreElement>(null);

  // Auto-scroll to bottom when new lines arrive
  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [lines]);

  const getLineColor = (type: TerminalLineProps['type']): string => {
    switch (type) {
      case 'module':
        return '#00FFFF'; // Cyan
      case 'input':
        return '#888888'; // Dark grey
      case 'output':
        return '#FFFFFF'; // White
      case 'complete':
        return '#00FF00'; // Green
      case 'event':
        return '#00FFFF'; // Cyan
      case 'decision':
        return '#FF00FF'; // Magenta
      case 'error':
        return '#FF4444'; // Red
      default:
        return '#FFFFFF';
    }
  };

  const handleCopyLogs = () => {
    if (contentRef.current) {
      const text = contentRef.current.innerText;
      navigator.clipboard.writeText(text);
      // Visual feedback
      const btn = (event?.target as HTMLElement)?.closest('button');
      if (btn) {
        const originalText = btn.textContent;
        btn.textContent = '✓ Copied!';
        setTimeout(() => {
          btn.textContent = originalText;
        }, 2000);
      }
    }
  };

  const handleClearLogs = () => {
    // This would be handled by the parent component
    console.log('Clear logs requested');
  };

  const displayLines = lines.slice(-200); // Keep last 200 lines max

  return (
    <div
      className={`fixed bottom-0 right-0 h-screen transition-all duration-300 ${
        isOpen ? 'w-2/5 opacity-100' : 'w-0 opacity-0 pointer-events-none'
      } bg-[#0a0a0a] border-l border-[#333333] flex flex-col z-40`}
    >
      {/* Header */}
      <div className="bg-[#1a1a1a] border-b border-[#333333] p-4 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-[#00FF00] font-bold text-sm tracking-wider">
            GHOST BACKEND
          </span>
          <div className="flex items-center gap-2">
            <div
              className={`w-2 h-2 rounded-full ${
                isLive
                  ? 'bg-[#FF0000] animate-pulse'
                  : 'bg-[#555555]'
              }`}
            />
            <span className="text-[#555555] text-xs">
              {isLive ? '● LIVE' : '● IDLE'}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleClearLogs}
            className="p-1.5 hover:bg-[#333333] rounded text-[#888888] hover:text-[#00FF00] transition-colors"
            title="Clear logs"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            onClick={handleCopyLogs}
            className="p-1.5 hover:bg-[#333333] rounded text-[#888888] hover:text-[#00FF00] transition-colors"
            title="Copy logs to clipboard"
          >
            <Copy className="w-4 h-4" />
          </button>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-[#333333] rounded text-[#888888] hover:text-[#FF4444] transition-colors"
            title="Close terminal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto font-mono text-xs bg-[#0a0a0a] p-4">
        <pre
          ref={contentRef}
          className="whitespace-pre-wrap break-words text-[#00FF00]"
        >
          {displayLines.map((line, idx) => (
            <div
              key={idx}
              style={{
                color: getLineColor(line.type),
                opacity: idx < displayLines.length - 150 ? 0.5 : 1,
              }}
            >
              <span className="text-[#555555]">[{line.timestamp}]</span>{' '}
              {line.text}
            </div>
          ))}
          <div ref={terminalEndRef} />
        </pre>
        {displayLines.length === 0 && (
          <div className="text-[#555555] text-center py-20">
            Waiting for backend events...
          </div>
        )}
      </div>
    </div>
  );
};

export default BackendTerminal;
