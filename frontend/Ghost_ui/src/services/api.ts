import axios from 'axios';

const API_BASE = 'http://localhost:5000/api';
const TOKEN = 'mock-token-for-demo';

const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Authorization': `Bearer ${TOKEN}`,
    'Content-Type': 'application/json',
  },
});

// Customers
export const fetchCustomers = () => api.get('/customers');
export const fetchCustomer = (id: number) => api.get(`/customers/${id}`);

// Events
export const fetchEvents = () => api.get('/events');
export const simulateEvent = (data: any) => api.post('/events', data);

// Rules
export const fetchRules = () => api.get('/rules');
export const createRule = (data: any) => api.post('/rules', data);
export const updateRule = (id: number, data: any) => api.put(`/rules/${id}`, data);

// Audit
export const fetchAuditLogs = () => api.get('/audit');
export const verifyAudit = () => api.post('/audit/verify');

// Actions (optional)
export const fetchActions = () => api.get('/actions');