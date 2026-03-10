# G.H.O.S.T - Customer Churn Prevention System

**GHOST** is a full-stack customer retention platform that uses ML-powered decision intelligence to prevent churn through automated, transparent interventions.

## Architecture

### Backend (Flask/Python)
- 5-module decision pipeline with full audit trails
- ML-based churn prediction (XGBoost) with rules engine fallback
- Multi-channel notifications (Twilio SMS/WhatsApp, Bolna.ai voice calls, email)
- Real-time SSE streaming for live decision logs
- SQLite database with Customer, Event, Rule, Action, and AuditLog models

### Frontend (React/TypeScript/Vite)
- Real-time dashboard with live event feed
- Scenario testing interface for decision simulation
- Rules management UI
- Metrics visualization with circular gauges
- Audit trail viewer
- Backend terminal for live pipeline logs

## Core Decision Engine

The system processes customer friction events (delays, complaints, engagement drops) through a 5-stage pipeline:

1. **Event Ingestion** - Validates and normalizes event data
2. **Friction Scoring** - Calculates churn risk from delays, severity, and history
3. **Customer Context** - Loads tier, LTV, tenure, communication preferences
4. **Rules Engine** - Applies business rules (risk × tier matrix)
5. **Decision Engine** - ML prediction with rule conflict resolution

### Decision Paths
- **RULE_CONFIRMED**: ML agrees with rules or unavailable
- **RULE_OVERRIDDEN**: ML contradicts rules with higher confidence
- **ML_FALLBACK**: Rules-only mode

## Setup

### Backend Setup

1. Navigate to backend directory:
```bash
cd backend/Ghost_backend
```

2. Create virtual environment:
```bash
python3 -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
```

3. Install dependencies:
```bash
pip install -r requirements.txt
```

4. Configure environment variables:
```bash
cp .env.example .env
# Edit .env with your credentials
```

5. Run the application:
```bash
python app.py
```

### Frontend Setup

1. Navigate to frontend directory:
```bash
cd frontend/Ghost_ui
```

2. Install dependencies:
```bash
npm install
```

3. Run development server:
```bash
npm run dev
```

## Environment Variables

See `.env.example` in the backend directory for required configuration:
- Twilio credentials (SMS/WhatsApp)
- Bolna.ai API key (voice calls)
- Google Apps Script URL (email)
- Currency settings

## Tech Stack

**Backend**: Flask, SQLAlchemy, NumPy, XGBoost, Twilio, Bolna.ai  
**Frontend**: React 18, TypeScript, Vite, TailwindCSS, Axios, Lucide icons  
**ML**: XGBoost, scikit-learn, joblib

## Features

- Transparent decision-making with structured module logs
- Graceful ML degradation (XGBoost → placeholder → rules-only)
- Customer tier-based action recommendations (refund/credit/email/none)
- Real-time notification delivery with acknowledgment tracking
- Full audit trail for compliance and debugging
- Mock data generation for testing

## Documentation

- [Decision Engine Architecture](backend/Ghost_backend/DECISION_ENGINE_ARCHITECTURE.md)
- [Twilio Integration](backend/Ghost_backend/TWILIO_INTEGRATION.md)
- [Bolna Integration](backend/Ghost_backend/BOLNA_INTEGRATION.md)
- [SSE API Documentation](backend/Ghost_backend/SSE_API_DOCUMENTATION.md)
- [Terminal Logs Integration](TERMINAL_LOGS_INTEGRATION.md)

## License

MIT
