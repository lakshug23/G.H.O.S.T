import { FrictionEvent, Rule, AuditLog, Metrics } from './types';

export const mockEvents: FrictionEvent[] = [
  {
    id: 'EVT-001',
    orderId: 'ORD-2024-8471',
    customerName: 'Sarah Chen',
    customerEmail: 'sarah.chen@techcorp.com',
    eventType: 'delay',
    delayDuration: '3h 24m',
    severity: 'high',
    timestamp: new Date(Date.now() - 5 * 60000),
    processingStatus: 'processed',
    churnProbability: 78,
    actionsTaken: '₹1200 credit issued, Premium support assigned',
    customerTier: 'Platinum',
    customerLtv: 12500,
    decisionLog: [
      'Detected 3h 24m delay on high-priority route',
      'Customer tier: Platinum (LTV: $12,500)',
      'Churn risk calculated: 78%',
      'Applied Rule #3: Issue credit + premium support',
      'Credit of ₹1200 approved and issued',
      'Support ticket escalated to premium queue'
    ],
    auditHash: '0xA7F3E9D2C1B5A8E4F6D9C2B1A5E8F3D7C9B2A6E1F4D8C3B7A2E5F9D1C6B3A8E4'
  },
  {
    id: 'EVT-002',
    orderId: 'ORD-2024-8465',
    customerName: 'Marcus Rodriguez',
    customerEmail: 'marcus.r@globalshipping.io',
    eventType: 'weather',
    delayDuration: '1h 45m',
    severity: 'medium',
    timestamp: new Date(Date.now() - 18 * 60000),
    processingStatus: 'processed',
    churnProbability: 42,
    actionsTaken: 'Proactive notification sent',
    customerTier: 'Gold',
    customerLtv: 8200,
    decisionLog: [
      'Weather delay detected: 1h 45m',
      'Customer tier: Gold (LTV: $8,200)',
      'Churn risk: 42% - moderate',
      'Applied Rule #5: Send proactive notification',
      'SMS and email notification dispatched',
      'Customer acknowledged receipt'
    ],
    auditHash: '0xB2E6F1D3C4A7B9E2F5D8C1A6B3E9F2D7C5A8B1E4F3D9C2A7B6E1F5D4C8A3B9E2'
  },
  {
    id: 'EVT-003',
    orderId: 'ORD-2024-8452',
    customerName: 'Emily Watson',
    customerEmail: 'e.watson@retailpro.com',
    eventType: 'damage',
    delayDuration: '0h 0m',
    severity: 'high',
    timestamp: new Date(Date.now() - 35 * 60000),
    processingStatus: 'processed',
    churnProbability: 85,
    actionsTaken: '₹2000 credit + expedited replacement',
    customerTier: 'Platinum',
    customerLtv: 15800,
    decisionLog: [
      'Package damage reported by carrier',
      'Customer tier: Platinum (LTV: $15,800)',
      'Churn risk: 85% - critical',
      'Applied Rule #1: Damage protocol for VIP',
      '₹2000 credit issued immediately',
      'Replacement shipment expedited (next-day)',
      'Personal apology email from account manager'
    ],
    auditHash: '0xC8F2D5A1B4E7C3F9D2A6B8E1F4D7C2A9B5E3F8D1C6A4B7E2F9D5C3A1B8E6F4D2'
  },
  {
    id: 'EVT-004',
    orderId: 'ORD-2024-8438',
    customerName: 'James Park',
    customerEmail: 'jpark@startup.ventures',
    eventType: 'customs',
    delayDuration: '6h 12m',
    severity: 'medium',
    timestamp: new Date(Date.now() - 52 * 60000),
    processingStatus: 'processed',
    churnProbability: 55,
    actionsTaken: '₹800 credit, documentation assistance',
    customerTier: 'Silver',
    customerLtv: 3400,
    decisionLog: [
      'Customs clearance delay: 6h 12m',
      'Customer tier: Silver (LTV: $3,400)',
      'Churn risk: 55%',
      'Applied Rule #7: Customs support package',
      '₹800 credit approved',
      'Customs broker assigned to assist',
      'Expected clearance time communicated'
    ],
    auditHash: '0xD3A8F4B2E6C1D9F5A7B3E2C8F1D4A6B9E5C2F7D3A1B8E4C6F2D9A5B1E7C4F3D8'
  },
  {
    id: 'EVT-005',
    orderId: 'ORD-2024-8421',
    customerName: 'Linda Thompson',
    customerEmail: 'l.thompson@manufacturing.co',
    eventType: 'delay',
    delayDuration: '45m',
    severity: 'low',
    timestamp: new Date(Date.now() - 78 * 60000),
    processingStatus: 'processed',
    churnProbability: 18,
    actionsTaken: 'Automated status update',
    customerTier: 'Bronze',
    customerLtv: 1200,
    decisionLog: [
      'Minor delay detected: 45m',
      'Customer tier: Bronze (LTV: $1,200)',
      'Churn risk: 18% - low',
      'Applied Rule #12: Standard notification',
      'Automated tracking update sent',
      'No intervention required'
    ],
    auditHash: '0xE7B1F9C5D2A8E3F6B4C1D7A9E2F5C8B3D6A1E4F2C9B7D5A3E8F1C4B2D9A6E5F3'
  }
];

export const mockRules: Rule[] = [
  {
    id: 'RULE-001',
    name: 'VIP Damage Protocol',
    priority: 1,
    conditions: [
      { field: 'eventType', operator: 'equals', value: 'damage' },
      { field: 'customerTier', operator: 'equals', value: 'Platinum' }
    ],
    action: {
      type: 'credit',
      parameters: { amount: 25, additionalActions: ['expedite', 'premium_support'] }
    },
    active: true
  },
  {
    id: 'RULE-002',
    name: 'High Delay - Gold Tier',
    priority: 2,
    conditions: [
      { field: 'delayMinutes', operator: 'greater_than', value: 120 },
      { field: 'customerTier', operator: 'in', value: 'Gold,Platinum' }
    ],
    action: {
      type: 'credit',
      parameters: { amount: 15 }
    },
    active: true
  },
  {
    id: 'RULE-003',
    name: 'Critical Churn Prevention',
    priority: 3,
    conditions: [
      { field: 'churnProbability', operator: 'greater_than', value: 70 }
    ],
    action: {
      type: 'upgrade',
      parameters: { upgradeTo: 'premium_support', duration: '30_days' }
    },
    active: true
  },
  {
    id: 'RULE-004',
    name: 'Weather Delay - Proactive Communication',
    priority: 4,
    conditions: [
      { field: 'eventType', operator: 'equals', value: 'weather' }
    ],
    action: {
      type: 'notify',
      parameters: { channels: ['email', 'sms'], template: 'weather_delay' }
    },
    active: true
  },
  {
    id: 'RULE-005',
    name: 'Standard Delay Protocol',
    priority: 10,
    conditions: [
      { field: 'delayMinutes', operator: 'greater_than', value: 30 }
    ],
    action: {
      type: 'notify',
      parameters: { channels: ['email'], template: 'standard_delay' }
    },
    active: false
  }
];

export const mockAuditLogs: AuditLog[] = [
  {
    id: 'LOG-001',
    timestamp: new Date(Date.now() - 5 * 60000),
    summary: 'Event EVT-001 → ₹1200 credit + premium support',
    hash: '0xA7F3E9D2C1B5A8E4F6D9C2B1A5E8F3D7C9B2A6E1F4D8C3B7A2E5F9D1C6B3A8E4',
    previousHash: '0xB2E6F1D3C4A7B9E2F5D8C1A6B3E9F2D7C5A8B1E4F3D9C2A7B6E1F5D4C8A3B9E2'
  },
  {
    id: 'LOG-002',
    timestamp: new Date(Date.now() - 18 * 60000),
    summary: 'Event EVT-002 → Proactive notification sent',
    hash: '0xB2E6F1D3C4A7B9E2F5D8C1A6B3E9F2D7C5A8B1E4F3D9C2A7B6E1F5D4C8A3B9E2',
    previousHash: '0xC8F2D5A1B4E7C3F9D2A6B8E1F4D7C2A9B5E3F8D1C6A4B7E2F9D5C3A1B8E6F4D2'
  },
  {
    id: 'LOG-003',
    timestamp: new Date(Date.now() - 35 * 60000),
    summary: 'Event EVT-003 → ₹2000 credit + expedited replacement',
    hash: '0xC8F2D5A1B4E7C3F9D2A6B8E1F4D7C2A9B5E3F8D1C6A4B7E2F9D5C3A1B8E6F4D2',
    previousHash: '0xD3A8F4B2E6C1D9F5A7B3E2C8F1D4A6B9E5C2F7D3A1B8E4C6F2D9A5B1E7C4F3D8'
  },
  {
    id: 'LOG-004',
    timestamp: new Date(Date.now() - 52 * 60000),
    summary: 'Event EVT-004 → ₹800 credit + customs assistance',
    hash: '0xD3A8F4B2E6C1D9F5A7B3E2C8F1D4A6B9E5C2F7D3A1B8E4C6F2D9A5B1E7C4F3D8',
    previousHash: '0xE7B1F9C5D2A8E3F6B4C1D7A9E2F5C8B3D6A1E4F2C9B7D5A3E8F1C4B2D9A6E5F3'
  },
  {
    id: 'LOG-005',
    timestamp: new Date(Date.now() - 78 * 60000),
    summary: 'Event EVT-005 → Automated status update',
    hash: '0xE7B1F9C5D2A8E3F6B4C1D7A9E2F5C8B3D6A1E4F2C9B7D5A3E8F1C4B2D9A6E5F3',
    previousHash: '0xF1C4D8A2E9B5F3C7D1A6E2B9F4C8D5A3E7B1F6C2D9A4E8B3F1C7D2A5E9B6F4C1'
  }
];

export const mockMetrics: Metrics = {
  eventsResolved: 1247,
  ticketsAvoided: 892,
  avgChurnRisk: 34.5,
  satisfactionUplift: 23.7,
  actionsByType: [
    { type: 'Credit Issued', count: 523 },
    { type: 'Notification Sent', count: 412 },
    { type: 'Expedited Shipping', count: 187 },
    { type: 'Support Upgrade', count: 125 }
  ],
  eventsTrend: [
    { date: '2024-02-20', count: 45 },
    { date: '2024-02-21', count: 52 },
    { date: '2024-02-22', count: 38 },
    { date: '2024-02-23', count: 61 },
    { date: '2024-02-24', count: 48 },
    { date: '2024-02-25', count: 55 },
    { date: '2024-02-26', count: 42 }
  ]
};
