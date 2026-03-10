export type EventType = 'delay' | 'damage' | 'lost' | 'weather' | 'customs';
export type Severity = 'low' | 'medium' | 'high';
export type ProcessingStatus = 'processed' | 'pending';
export type CustomerTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';
export type ActionType = 'credit' | 'upgrade' | 'notify' | 'expedite';

export interface FrictionEvent {
  id: string;
  orderId: string;
  customerName: string;
  customerEmail: string;
  eventType: EventType;
  delayDuration: string;
  severity: Severity;
  timestamp: Date;
  processingStatus: ProcessingStatus;
  churnProbability: number;
  actionsTaken: string;
  customerTier: CustomerTier;
  customerLtv: number;
  decisionLog: string[];
  auditHash: string;
}

export interface Customer {
  name: string;
  email: string;
  tier: CustomerTier;
  ltv: number;
  recentEvents: {
    date: string;
    type: string;
    outcome: string;
  }[];
}

export interface Rule {
  id: string;
  name: string;
  priority: number;
  conditions: RuleCondition[];
  action: RuleAction;
  active: boolean;
}

export interface RuleCondition {
  field: string;
  operator: string;
  value: string | number;
}

export interface RuleAction {
  type: ActionType;
  parameters: Record<string, any>;
}

export interface AuditLog {
  id: string;
  timestamp: Date;
  summary: string;
  hash: string;
  previousHash: string;
}

export interface Metrics {
  eventsResolved: number;
  ticketsAvoided: number;
  avgChurnRisk: number;
  satisfactionUplift: number;
  actionsByType: { type: string; count: number }[];
  eventsTrend: { date: string; count: number }[];
}
