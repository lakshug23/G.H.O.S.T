import { useState } from 'react';
import { Plus, Edit2, Trash2, Settings } from 'lucide-react';
import GlassCard from '../components/GlassCard';
import Badge from '../components/Badge';
import { Rule, RuleCondition, ActionType } from '../types';

interface RulesProps {
  rules: Rule[];
  onToggleRule: (id: string) => void;
  onCreateRule: (rule: Omit<Rule, 'id'>) => void;
  onDeleteRule: (id: string) => void;
}

export default function Rules({ rules, onToggleRule, onCreateRule, onDeleteRule }: RulesProps) {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRule, setNewRule] = useState<Omit<Rule, 'id'>>({
    name: '',
    priority: 5,
    conditions: [{ field: 'eventType', operator: 'equals', value: '' }],
    action: { type: 'credit', parameters: { amount: 10 } },
    active: true
  });

  const handleCreateRule = () => {
    if (newRule.name.trim()) {
      onCreateRule(newRule);
      setShowCreateModal(false);
      setNewRule({
        name: '',
        priority: 5,
        conditions: [{ field: 'eventType', operator: 'equals', value: '' }],
        action: { type: 'credit', parameters: { amount: 10 } },
        active: true
      });
    }
  };

  const addCondition = () => {
    setNewRule({
      ...newRule,
      conditions: [...newRule.conditions, { field: 'eventType', operator: 'equals', value: '' }]
    });
  };

  const updateCondition = (index: number, field: keyof RuleCondition, value: string | number) => {
    const updated = [...newRule.conditions];
    updated[index] = { ...updated[index], [field]: value };
    setNewRule({ ...newRule, conditions: updated });
  };

  const removeCondition = (index: number) => {
    setNewRule({
      ...newRule,
      conditions: newRule.conditions.filter((_, i) => i !== index)
    });
  };

  const formatConditions = (conditions: RuleCondition[]) => {
    return conditions.map(c => `${c.field} ${c.operator} ${c.value}`).join(' AND ');
  };

  const formatAction = (action: Rule['action']) => {
    if (action.type === 'credit') {
      return `Issue $${action.parameters.amount} credit`;
    }
    if (action.type === 'notify') {
      return `Send notification via ${action.parameters.channels?.join(', ')}`;
    }
    if (action.type === 'upgrade') {
      return `Upgrade to ${action.parameters.upgradeTo}`;
    }
    if (action.type === 'expedite') {
      return 'Expedite shipping';
    }
    return action.type;
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl font-bold text-white mb-2">Rules Configuration</h1>
          <p className="text-gray-400">Define automated response rules for friction events</p>
        </div>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-lg hover:from-cyan-400 hover:to-blue-500 transition-all duration-300 shadow-lg hover:shadow-cyan-500/50"
        >
          <Plus className="w-5 h-5" />
          Create Rule
        </button>
      </div>

      <div className="space-y-4">
        {rules.map((rule) => (
          <GlassCard key={rule.id} className="p-6">
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-3 mb-2">
                  <h3 className="text-lg font-semibold text-white">{rule.name}</h3>
                  <Badge variant={rule.active ? 'processed' : 'pending'}>
                    Priority {rule.priority}
                  </Badge>
                  {rule.active && <Badge variant="processed">ACTIVE</Badge>}
                </div>

                <div className="space-y-2 mb-3">
                  <div>
                    <p className="text-xs text-gray-400 mb-1">Conditions</p>
                    <p className="text-sm text-gray-300 font-mono bg-white/5 rounded px-3 py-2 border border-white/10">
                      {formatConditions(rule.conditions)}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs text-gray-400 mb-1">Action</p>
                    <p className="text-sm text-cyan-400 font-medium">
                      {formatAction(rule.action)}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-3 ml-4">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rule.active}
                    onChange={() => onToggleRule(rule.id)}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-500"></div>
                </label>

                <button className="p-2 text-gray-400 hover:text-cyan-400 transition-colors">
                  <Edit2 className="w-5 h-5" />
                </button>

                <button
                  onClick={() => onDeleteRule(rule.id)}
                  className="p-2 text-gray-400 hover:text-red-400 transition-colors"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              </div>
            </div>
          </GlassCard>
        ))}
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
          <GlassCard className="max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 animate-scale-in">
            <div className="flex items-center gap-3 mb-6">
              <Settings className="w-6 h-6 text-cyan-400" />
              <h2 className="text-2xl font-bold text-white">Create New Rule</h2>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Rule Name
                </label>
                <input
                  type="text"
                  value={newRule.name}
                  onChange={(e) => setNewRule({ ...newRule, name: e.target.value })}
                  className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500 transition-colors"
                  placeholder="e.g., High Priority Delay Response"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Priority
                </label>
                <input
                  type="number"
                  value={newRule.priority}
                  onChange={(e) => setNewRule({ ...newRule, priority: parseInt(e.target.value) })}
                  className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-cyan-500 transition-colors"
                  min="1"
                  max="100"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-300">
                    Conditions
                  </label>
                  <button
                    onClick={addCondition}
                    className="text-sm text-cyan-400 hover:text-cyan-300 transition-colors"
                  >
                    + Add Condition
                  </button>
                </div>

                <div className="space-y-3">
                  {newRule.conditions.map((condition, index) => (
                    <div key={index} className="flex gap-2">
                      <select
                        value={condition.field}
                        onChange={(e) => updateCondition(index, 'field', e.target.value)}
                        className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-cyan-500 transition-colors"
                      >
                        <option value="eventType">Event Type</option>
                        <option value="customerTier">Customer Tier</option>
                        <option value="delayMinutes">Delay (minutes)</option>
                        <option value="churnProbability">Churn Risk</option>
                      </select>

                      <select
                        value={condition.operator}
                        onChange={(e) => updateCondition(index, 'operator', e.target.value)}
                        className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-cyan-500 transition-colors"
                      >
                        <option value="equals">Equals</option>
                        <option value="greater_than">Greater Than</option>
                        <option value="less_than">Less Than</option>
                        <option value="in">In</option>
                      </select>

                      <input
                        type="text"
                        value={condition.value}
                        onChange={(e) => updateCondition(index, 'value', e.target.value)}
                        className="flex-1 px-3 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-cyan-500 transition-colors"
                        placeholder="Value"
                      />

                      {newRule.conditions.length > 1 && (
                        <button
                          onClick={() => removeCondition(index)}
                          className="px-3 text-red-400 hover:text-red-300 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Action Type
                </label>
                <select
                  value={newRule.action.type}
                  onChange={(e) => setNewRule({
                    ...newRule,
                    action: { type: e.target.value as ActionType, parameters: {} }
                  })}
                  className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-cyan-500 transition-colors"
                >
                  <option value="credit">Issue Credit</option>
                  <option value="notify">Send Notification</option>
                  <option value="upgrade">Upgrade Service</option>
                  <option value="expedite">Expedite Shipping</option>
                </select>
              </div>

              {newRule.action.type === 'credit' && (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">
                    Credit Amount ($)
                  </label>
                  <input
                    type="number"
                    value={newRule.action.parameters.amount || 10}
                    onChange={(e) => setNewRule({
                      ...newRule,
                      action: { ...newRule.action, parameters: { amount: parseInt(e.target.value) } }
                    })}
                    className="w-full px-4 py-2 bg-white/5 border border-white/10 rounded-lg text-white focus:outline-none focus:border-cyan-500 transition-colors"
                    min="1"
                  />
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6 pt-6 border-t border-white/10">
              <button
                onClick={handleCreateRule}
                className="flex-1 px-6 py-3 bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold rounded-lg hover:from-cyan-400 hover:to-blue-500 transition-all duration-300"
              >
                Create Rule
              </button>
              <button
                onClick={() => setShowCreateModal(false)}
                className="flex-1 px-6 py-3 bg-white/5 text-white font-semibold rounded-lg hover:bg-white/10 transition-colors border border-white/10"
              >
                Cancel
              </button>
            </div>
          </GlassCard>
        </div>
      )}
    </div>
  );
}
