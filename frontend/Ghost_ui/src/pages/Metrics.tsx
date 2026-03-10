import { TrendingUp, Users, MessageSquare, Smile } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import { Metrics as MetricsType } from '../types';

interface MetricsProps {
  metrics: MetricsType;
}

export default function Metrics({ metrics }: MetricsProps) {
  const kpiCards = [
    {
      title: 'Friction Events Resolved',
      value: metrics.eventsResolved.toLocaleString(),
      icon: TrendingUp,
      color: 'from-cyan-500 to-blue-600',
      bgColor: 'bg-cyan-500/20',
      textColor: 'text-cyan-400'
    },
    {
      title: 'Support Tickets Avoided',
      value: metrics.ticketsAvoided.toLocaleString(),
      icon: MessageSquare,
      color: 'from-green-500 to-emerald-600',
      bgColor: 'bg-green-500/20',
      textColor: 'text-green-400'
    },
    {
      title: 'Avg Churn Risk',
      value: `${metrics.avgChurnRisk}%`,
      icon: Users,
      color: 'from-orange-500 to-amber-600',
      bgColor: 'bg-orange-500/20',
      textColor: 'text-orange-400'
    },
    {
      title: 'Customer Satisfaction Uplift',
      value: `+${metrics.satisfactionUplift}%`,
      icon: Smile,
      color: 'from-purple-500 to-pink-600',
      bgColor: 'bg-purple-500/20',
      textColor: 'text-purple-400'
    }
  ];

  const maxActionCount = Math.max(...metrics.actionsByType.map(a => a.count));
  const maxEventCount = Math.max(...metrics.eventsTrend.map(e => e.count));

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white mb-2">Performance Metrics</h1>
        <p className="text-gray-400">Real-time analytics and impact measurement</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {kpiCards.map((kpi, index) => {
          const Icon = kpi.icon;
          return (
            <GlassCard key={index} className="p-6 hover:scale-105 transition-transform duration-300">
              <div className="flex items-start justify-between mb-4">
                <div className={`p-3 rounded-lg ${kpi.bgColor}`}>
                  <Icon className={`w-6 h-6 ${kpi.textColor}`} />
                </div>
              </div>
              <div>
                <p className="text-sm text-gray-400 mb-1">{kpi.title}</p>
                <p className={`text-3xl font-bold ${kpi.textColor}`}>
                  {kpi.value}
                </p>
              </div>
            </GlassCard>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-6">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-white mb-1">Actions by Type</h2>
            <p className="text-sm text-gray-400">Distribution of automated interventions (Last 7 days)</p>
          </div>

          <div className="space-y-4">
            {metrics.actionsByType.map((action, index) => {
              const percentage = (action.count / maxActionCount) * 100;
              const colors = [
                'from-cyan-500 to-blue-600',
                'from-green-500 to-emerald-600',
                'from-orange-500 to-amber-600',
                'from-purple-500 to-pink-600'
              ];

              return (
                <div key={index}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium text-gray-300">{action.type}</span>
                    <span className="text-sm font-bold text-white">{action.count}</span>
                  </div>
                  <div className="w-full h-3 bg-white/5 rounded-full overflow-hidden">
                    <div
                      className={`h-full bg-gradient-to-r ${colors[index % colors.length]} transition-all duration-1000 rounded-full`}
                      style={{ width: `${percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </GlassCard>

        <GlassCard className="p-6">
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-white mb-1">Events Trend</h2>
            <p className="text-sm text-gray-400">Daily friction events over the last 7 days</p>
          </div>

          <div className="h-64 flex items-end justify-between gap-2">
            {metrics.eventsTrend.map((day, index) => {
              const height = (day.count / maxEventCount) * 100;
              const isToday = index === metrics.eventsTrend.length - 1;

              return (
                <div key={index} className="flex-1 flex flex-col items-center gap-2 group">
                  <div className="w-full flex items-end h-48 relative">
                    <div
                      className={`w-full rounded-t-lg transition-all duration-500 ${
                        isToday
                          ? 'bg-gradient-to-t from-cyan-500 to-blue-600'
                          : 'bg-gradient-to-t from-cyan-500/50 to-blue-600/50'
                      } group-hover:opacity-80 cursor-pointer`}
                      style={{ height: `${height}%` }}
                    >
                      <div className="absolute -top-8 left-1/2 transform -translate-x-1/2 opacity-0 group-hover:opacity-100 transition-opacity bg-black/90 px-2 py-1 rounded text-xs text-white whitespace-nowrap">
                        {day.count} events
                      </div>
                    </div>
                  </div>
                  <span className="text-xs text-gray-400">
                    {new Date(day.date).toLocaleDateString('en-US', { weekday: 'short' })}
                  </span>
                </div>
              );
            })}
          </div>
        </GlassCard>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <GlassCard className="p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
            <h3 className="text-sm font-semibold text-white">System Status</h3>
          </div>
          <p className="text-2xl font-bold text-green-400 mb-1">Operational</p>
          <p className="text-xs text-gray-400">All systems running smoothly</p>
        </GlassCard>

        <GlassCard className="p-6">
          <div className="flex items-center gap-3 mb-3">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-white">Response Time</h3>
          </div>
          <p className="text-2xl font-bold text-cyan-400 mb-1">143ms</p>
          <p className="text-xs text-gray-400">Average decision latency</p>
        </GlassCard>

        <GlassCard className="p-6">
          <div className="flex items-center gap-3 mb-3">
            <Users className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-semibold text-white">Active Customers</h3>
          </div>
          <p className="text-2xl font-bold text-purple-400 mb-1">8,429</p>
          <p className="text-xs text-gray-400">Currently being monitored</p>
        </GlassCard>
      </div>
    </div>
  );
}
