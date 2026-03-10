import { useState } from 'react';
import { Shield, Copy, CheckCircle, Link } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import Toast from '../components/Toast';
import { AuditLog } from '../types';

interface AuditTrailProps {
  logs: AuditLog[];
  onVerifyIntegrity: () => Promise<boolean>;
}

export default function AuditTrail({ logs, onVerifyIntegrity }: AuditTrailProps) {
  const [verifying, setVerifying] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const handleVerify = async () => {
    setVerifying(true);
    const success = await onVerifyIntegrity();
    setTimeout(() => {
      setVerifying(false);
      setToast({
        message: success
          ? 'Blockchain integrity verified successfully!'
          : 'Integrity verification failed - tampering detected!',
        type: success ? 'success' : 'error'
      });
    }, 1500);
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setToast({
      message: 'Hash copied to clipboard!',
      type: 'success'
    });
  };

  const formatTimestamp = (date: Date) => {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(date);
  };

  const truncateHash = (hash: string) => {
    return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Audit Trail</h1>
          <p className="text-gray-400">Immutable blockchain record of all system actions</p>
        </div>
        <button
          onClick={handleVerify}
          disabled={verifying}
          className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-semibold rounded-lg hover:from-green-400 hover:to-emerald-500 transition-all duration-300 shadow-lg hover:shadow-green-500/50 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Shield className={`w-5 h-5 ${verifying ? 'animate-pulse' : ''}`} />
          {verifying ? 'Verifying...' : 'Verify Integrity'}
        </button>
      </div>

      <div className="mb-8">
        <GlassCard className="p-6">
          <div className="flex items-center gap-3 mb-4">
            <Link className="w-6 h-6 text-cyan-400" />
            <h2 className="text-xl font-semibold text-white">Blockchain Visualization</h2>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-4">
            {logs.map((log, index) => (
              <div key={log.id} className="flex items-center">
                <div className="flex-shrink-0 group relative">
                  <div className="w-24 h-24 bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border-2 border-cyan-500/50 rounded-lg flex items-center justify-center hover:border-cyan-400 transition-all duration-300 cursor-pointer">
                    <div className="text-center">
                      <div className="text-xs text-gray-400 mb-1">Block</div>
                      <div className="text-lg font-bold text-white">{logs.length - index}</div>
                      <div className="text-xs text-cyan-400 mt-1">
                        {formatTimestamp(log.timestamp).split(',')[1]}
                      </div>
                    </div>
                  </div>
                  <div className="absolute hidden group-hover:block top-full left-0 mt-2 p-2 bg-black/90 border border-cyan-500/30 rounded text-xs text-gray-300 whitespace-nowrap z-10">
                    {truncateHash(log.hash)}
                  </div>
                </div>
                {index < logs.length - 1 && (
                  <div className="w-8 h-0.5 bg-gradient-to-r from-cyan-500/50 to-transparent flex-shrink-0" />
                )}
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      <div className="bg-white/5 backdrop-blur-lg border border-white/10 rounded-xl overflow-hidden">
        <table className="w-full">
          <thead>
            <tr className="border-b border-white/10">
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                ID
              </th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Timestamp
              </th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Summary
              </th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Hash
              </th>
              <th className="px-6 py-4 text-left text-xs font-semibold text-gray-400 uppercase tracking-wider">
                Previous Hash
              </th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr
                key={log.id}
                className="border-b border-white/5 hover:bg-white/5 transition-colors"
              >
                <td className="px-6 py-4 text-sm font-medium text-white">
                  {log.id}
                </td>
                <td className="px-6 py-4 text-sm text-gray-400">
                  {formatTimestamp(log.timestamp)}
                </td>
                <td className="px-6 py-4 text-sm text-gray-300">
                  {log.summary}
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono text-cyan-400">
                      {truncateHash(log.hash)}
                    </code>
                    <button
                      onClick={() => copyToClipboard(log.hash)}
                      className="p-1 text-gray-400 hover:text-cyan-400 transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </td>
                <td className="px-6 py-4">
                  <div className="flex items-center gap-2">
                    <code className="text-xs font-mono text-gray-500">
                      {truncateHash(log.previousHash)}
                    </code>
                    <button
                      onClick={() => copyToClipboard(log.previousHash)}
                      className="p-1 text-gray-400 hover:text-gray-300 transition-colors"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6">
        <GlassCard className="p-6">
          <div className="flex items-start gap-3">
            <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold text-white mb-1">Tamper-Proof Guarantee</h3>
              <p className="text-sm text-gray-400">
                Each log entry is cryptographically linked to the previous entry, creating an immutable chain.
                Any attempt to modify historical records will break the chain and be immediately detected during verification.
              </p>
            </div>
          </div>
        </GlassCard>
      </div>

      {toast && (
        <Toast
          message={toast.message}
          type={toast.type}
          onClose={() => setToast(null)}
        />
      )}
    </div>
  );
}
