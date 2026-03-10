import { X, Mail, DollarSign, Award } from 'lucide-react';
import Badge from './Badge';
import GlassCard from './GlassCard';
import { Customer } from '../types';

interface Customer360ModalProps {
  customer: Customer;
  onClose: () => void;
}

export default function Customer360Modal({ customer, onClose }: Customer360ModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <GlassCard className="max-w-2xl w-full p-6 animate-scale-in">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-2xl font-bold text-white mb-1">{customer.name}</h2>
            <div className="flex items-center gap-2 text-gray-400">
              <Mail className="w-4 h-4" />
              <span className="text-sm">{customer.email}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6">
          <div className="bg-white/5 rounded-lg p-4 border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <Award className="w-5 h-5 text-cyan-400" />
              <span className="text-gray-400 text-sm">Customer Tier</span>
            </div>
            <Badge variant={customer.tier.toLowerCase() as any} className="text-base px-3 py-1">
              {customer.tier}
            </Badge>
          </div>

          <div className="bg-white/5 rounded-lg p-4 border border-white/10">
            <div className="flex items-center gap-2 mb-2">
              <DollarSign className="w-5 h-5 text-green-400" />
              <span className="text-gray-400 text-sm">Lifetime Value</span>
            </div>
            <p className="text-2xl font-bold text-white">
              ${customer.ltv.toLocaleString()}
            </p>
          </div>
        </div>

        <div>
          <h3 className="text-lg font-semibold text-white mb-3">Recent Events</h3>
          <div className="space-y-2">
            {customer.recentEvents.map((event, index) => (
              <div
                key={index}
                className="bg-white/5 rounded-lg p-3 border border-white/10 hover:bg-white/10 transition-colors"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-medium text-white">{event.type}</span>
                  <span className="text-xs text-gray-400">{event.date}</span>
                </div>
                <p className="text-sm text-gray-400">{event.outcome}</p>
              </div>
            ))}
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
