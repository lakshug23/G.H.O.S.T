import { useState } from 'react';
import { Zap, Clock, AlertTriangle, Package, CloudRain, Anchor, ChevronDown, ChevronUp } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import Badge from '../components/Badge';
import CircularGauge from '../components/CircularGauge';
import Customer360Modal from '../components/Customer360Modal';
import { Customer } from '../types';

interface LiveEvent {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  eventType: string;
  delayDuration: string;
  severity: 'high' | 'medium' | 'low';
  timestamp: Date;
  processingStatus: 'processed' | 'pending';
  churnProbability: number;
  actionsTaken: string;
  customerTier: string;
  decisionLog: string[];
  auditHash: string;
}

type ModalCustomer = Customer;

interface LiveFeedProps {
  events?: LiveEvent[];
  onSimulateEvent?: () => void;
}

export default function LiveFeed({ 
  events = [],
  onSimulateEvent
}: LiveFeedProps) {
  const [expandedEvent, setExpandedEvent] = useState<string | null>(null);
  const [selectedCustomer, setSelectedCustomer] = useState<ModalCustomer | null>(null);

  const getEventIcon = (type: string) => {
    switch (type) {
      case 'delay': return <Clock className="w-5 h-5" />;
      case 'damage': return <AlertTriangle className="w-5 h-5" />;
      case 'lost': return <Package className="w-5 h-5" />;
      case 'weather': return <CloudRain className="w-5 h-5" />;
      case 'customs': return <Anchor className="w-5 h-5" />;
      default: return <AlertTriangle className="w-5 h-5" />;
    }
  };

  const getRelativeTime = (timestamp: any) => {
    const date = new Date(timestamp);
    const minutes = Math.floor((Date.now() - date.getTime()) / 60000);
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    return `${Math.floor(minutes / 60)}h ago`;
  };

  const handleCustomerClick = (customerName: string) => {
    setSelectedCustomer({
      name: customerName,
      email: 'customer@example.com',
      tier: 'Gold' as const,
      ltv: 5000,
      recentEvents: [
        {
          date: new Date().toISOString().split('T')[0],
          type: 'Recent Activity',
          outcome: 'System automated response'
        }
      ]
    });
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Live Friction Feed</h1>
          <p className="text-gray-400">Real-time monitoring of delivery events and automated resolutions</p>
        </div>
        {onSimulateEvent && (
          <button
            onClick={onSimulateEvent}
            className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-lg hover:from-cyan-400 hover:to-blue-500 transition-all duration-300 shadow-lg hover:shadow-cyan-500/50"
          >
            <Zap className="w-5 h-5" />
            Simulate Event
          </button>
        )}
      </div>

      <div className="space-y-4">
        {events.map((event) => (
          <GlassCard key={event.id} className="overflow-hidden">
            <div className="p-6">
              <div className="flex items-start gap-4">
                <div className={`p-3 rounded-lg ${
                  event.severity === 'high' ? 'bg-red-500/20 text-red-400' :
                  event.severity === 'medium' ? 'bg-orange-500/20 text-orange-400' :
                  'bg-green-500/20 text-green-400'
                }`}>
                  {getEventIcon(event.eventType)}
                </div>

                <div className="flex-1">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <h3 className="text-lg font-semibold text-white">
                          Order {event.orderId}
                        </h3>
                        <Badge variant={event.severity}>{event.severity.toUpperCase()}</Badge>
                        <Badge variant={event.processingStatus === 'processed' ? 'processed' : 'pending'}>
                          {event.processingStatus.toUpperCase()}
                        </Badge>
                      </div>
                      <button
                        onClick={() => handleCustomerClick(event.customerName)}
                        className="text-cyan-400 hover:text-cyan-300 transition-colors text-sm font-medium"
                      >
                        {event.customerName}
                      </button>
                    </div>

                    <div className="flex items-center gap-4">
                      <CircularGauge value={event.churnProbability || 0} />
                      <span className="text-sm text-gray-400">{getRelativeTime(event.timestamp)}</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4 mb-3">
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Event Type</p>
                      <p className="text-sm text-white capitalize">{event.eventType}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Delay Duration</p>
                      <p className="text-sm text-white">{event.delayDuration || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-xs text-gray-400 mb-1">Customer Tier</p>
                      <Badge variant={event.customerTier?.toLowerCase() as any}>
                        {event.customerTier}
                      </Badge>
                    </div>
                  </div>

                  <div className="bg-white/5 rounded-lg p-3 border border-white/10 mb-3">
                    <p className="text-sm text-gray-300">
                      <span className="font-semibold text-cyan-400">Actions: </span>
                      {event.actionsTaken}
                    </p>
                  </div>

                  <button
                    onClick={() => setExpandedEvent(expandedEvent === event.id ? null : event.id)}
                    className="flex items-center gap-2 text-sm text-gray-400 hover:text-cyan-400 transition-colors"
                  >
                    {expandedEvent === event.id ? (
                      <><ChevronUp className="w-4 h-4" /> Hide Details</>
                    ) : (
                      <><ChevronDown className="w-4 h-4" /> Show Details</>
                    )}
                  </button>
                </div>
              </div>

              {expandedEvent === event.id && (
                <div className="mt-4 pt-4 border-t border-white/10 animate-slide-down">
                  <h4 className="text-sm font-semibold text-white mb-2">Decision Log</h4>
                  <div className="space-y-2 mb-4">
                    {event.decisionLog?.map((log: string, index: number) => (
                      <div key={index} className="flex gap-3">
                        <div className="w-2 h-2 rounded-full bg-cyan-500 mt-1.5 flex-shrink-0" />
                        <p className="text-sm text-gray-400">{log}</p>
                      </div>
                    ))}
                  </div>
                  <div className="bg-black/20 rounded-lg p-3 border border-white/10">
                    <p className="text-xs text-gray-500 mb-1">Audit Hash</p>
                    <p className="text-xs font-mono text-gray-400 break-all">
                      {event.auditHash || 'Pending'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </GlassCard>
        ))}
      </div>

      {selectedCustomer && (
        <Customer360Modal
          customer={selectedCustomer}
          onClose={() => setSelectedCustomer(null)}
        />
      )}
    </div>
  );
}