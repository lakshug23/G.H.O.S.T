# GHOST Decision Engine Architecture

## Overview
Transparent, auditable 5-module pipeline for customer churn prevention decisions with full module logging and ML/Rules integration.

---

## Core Components

### 1. `log_module()` Helper
Structured logging for each pipeline module:
- **Input**: module_name, inputs dict, outputs dict, status
- **Output**: JSON-serializable structured log + terminal-friendly formatting
- **Features**: 
  - Timestamps (UTC)
  - Status symbols (✓, ⚠️, ✗)
  - Stream-safe (yieldable/flushable)
  - Fully auditable

```python
log = log_module('Event Ingestion', inputs, outputs, 'success')
# Returns: {'structured': {...}, 'terminal_line': '✓ [Event Ingestion] SUCCESS'}
```

---

## 5-Module Pipeline

### Module 1: Event Ingestion
**Purpose**: Validate and normalize incoming event data

**Inputs**:
- `event_type`: delay, damage, misroute, complaint, engagement_drop
- `delay_hours`: time delay in hours
- `severity`: low/medium/high
- `customer_history`: past events

**Outputs**:
- `delay_hours_normalized`: cleaned delay value
- `severity_score`: 1-3 scale
- `past_event_count`: count of prior events
- `validation_passed`: boolean status

**Logic**: Type validation, delay normalization, severity mapping

---

### Module 2: Friction Scoring
**Purpose**: Calculate churn risk from delays, complaints, engagement

**Formula**:
```
friction_score = base_friction + delay_penalty + recency_penalty
  base_friction    = severity / 3 (0-1 scale)
  delay_penalty    = min(delay_hours * 0.1, 0.5)
  recency_penalty  = exponential decay of past events (capped at 0.4)
```

**Risk Levels**:
- `HIGH` if friction_score ≥ 0.7
- `MEDIUM` if friction_score ≥ 0.4
- `LOW` otherwise

**Outputs**:
- `friction_score`: 0-1 value
- `risk_level`: HIGH/MEDIUM/LOW
- Penalty breakdown

---

### Module 3: Customer Context
**Purpose**: Load customer profile and historical data

**Extracts**:
- `customer_tier`: Platinum/Gold/Silver/Bronze
- `ltv_score`: lifetime value
- `tenure_months`: customer tenure
- `communication_preference`: email/sms/phone
- `past_issues`: count of prior actions
- `value_segment`: HIGH (>$500) / MEDIUM / LOW

**Handles**: Both dict and object inputs

---

### Module 4: Rules Engine
**Purpose**: Apply deterministic business rules

**Decision Matrix** (Risk × Tier):
```
HIGH + Platinum   → refund (confidence: 0.95)
HIGH + Gold       → credit (confidence: 0.90)
HIGH + Silver     → email  (confidence: 0.70)
MEDIUM + Platinum → credit (confidence: 0.85)
MEDIUM + Gold     → email  (confidence: 0.75)
MEDIUM + Silver   → none   (confidence: 0.65)
LOW + *           → email/none (varying confidence)
```

**Outputs**:
- `recommended_action`: string
- `confidence`: 0-1 probability
- `reason`: rule explanation
- `rule_matched`: boolean

---

### Module 5: Decision Engine
**Purpose**: Run ML churn prediction and resolve rule vs ML conflicts

**ML Prediction**:
- Loads real XGBoost model (or falls back to ml_placeholder)
- Computes churn probability (0-1)
- Derives action from churn threshold:
  - churn > 0.7 → refund (confidence 0.9)
  - churn > 0.5 → credit (confidence 0.8)
  - churn > 0.3 → email (confidence 0.7)
  - else → none (confidence 0.6)

**Decision Path Logic**:
```
if ML unavailable:
  decision_path = 'ML_FALLBACK'
  action = rule_action
elif ML action == rule action:
  decision_path = 'RULE_CONFIRMED'
  action = rule_action
else (conflict):
  if ML confidence > rule confidence:
    decision_path = 'RULE_OVERRIDDEN'
    action = ml_action
  else:
    decision_path = 'RULE_CONFIRMED'
    action = rule_action
```

**Outputs**:
- `final_action`: recommended action string
- `decision_path`: RULE_CONFIRMED / RULE_OVERRIDDEN / ML_FALLBACK
- `ml_churn_probability`: 0-1 value (null if unavailable)
- `rule_was_overridden`: boolean

---

## Main Orchestrator: `predict_decision()`

**Signature**:
```python
predict_decision(
  customer,              # dict or ORM object
  event_data,           # dict with event_type, delay_hours, severity
  customer_history=None, # list of past event dicts
  use_fallback=False    # force rules-only mode
)
```

**Returns**:
```python
{
  'success': bool,
  'final_decision': str,        # recommended action
  'decision_path': str,         # RULE_CONFIRMED/RULE_OVERRIDDEN/ML_FALLBACK
  'module_logs': [log1, log2, ...],  # Full audit trail (5 logs)
  'churn_probability': float,   # from ML (null if unavailable)
  'customer_id': int/str,
  'error': str            # if success=False
}
```

**Execution Flow**:
1. Module 1: Event Ingestion → validate event
2. Module 2: Friction Scoring → compute risk
3. Module 3: Customer Context → load profile
4. Module 4: Rules Engine → get rule recommendation
5. Module 5: Decision Engine → final decision with full audit

---

## Model Loading Strategy

**Priority Order**:
1. Real XGBoost models (xgboost_model.pkl, tier_encoder.pkl, etc.)
2. ml_placeholder.py fallback (predict_churn_probability)
3. Rules Engine only (if both ML options unavailable)

**Set via config.py**:
- `ML_MODEL_PATH`
- `ML_FALLBACK_ENABLED`

---

## Backwards Compatibility

**`process_event(event_id)` Legacy Function**:
- Retrieves event from database
- Converts to dict format
- Calls `predict_decision()`
- Returns simplified response with module count

---

## Audit Trail Features

**Each Module Log Contains**:
- `timestamp`: ISO UTC
- `module`: module name
- `status`: success/warning/error
- `inputs`: what went in
- `outputs`: what came out
- `terminal_line`: formatted for display

**Full Pipeline Log** is JSON-serializable for:
- Database audit logging
- Customer support transparency
- Decision debugging

---

## Usage Examples

### Example 1: Basic Decision
```python
customer = {
  'id': 123,
  'tier': 'Platinum',
  'ltv_score': 1500,
  'tenure_months': 36,
  'communication_preference': 'email'
}

event = {
  'event_type': 'delay',
  'delay_hours': 24,
  'severity': 'high'
}

result = predict_decision(customer, event)
# result['final_decision'] → 'refund'
# result['decision_path'] → 'RULE_CONFIRMED'
```

### Example 2: With History
```python
history = [
  {'action_taken': True},  # past issue with action
  {'action_taken': True},  # another issue
]

result = predict_decision(customer, event, history)
# Friction scoring uses recency_penalty from history
```

### Example 3: Rules-Only Mode (ML Disabled)
```python
result = predict_decision(
  customer, 
  event, 
  use_fallback=True  # Force decision rules only
)
# Will skip ML entirely
```

---

## Decision Path Semantics

- **RULE_CONFIRMED**: ML and rules agree, or ML unavailable → follow rules
- **RULE_OVERRIDDEN**: ML contradicts rules with higher confidence → use ML
- **ML_FALLBACK**: ML unavailable → use rules only

---

## Stream-Safe Design

All logging uses:
- `structured`: JSON-compatible dicts (database/storage)
- `terminal_line`: single-buffered strings (console output)
- No async I/O dependencies for basic logging

Can integrate with:
- SSE (Server-Sent Events) for live pipeline traces
- Message queues for audit trails
- Log aggregation systems (ELK, DataDog, etc.)

---

## Production Safety

✅ Graceful degradation (ML → rules → default)
✅ Full audit trail of all decisions
✅ Backwards compatible (process_event still works)
✅ No breaking changes to existing integrations
✅ Configurable ML paths and feature flags
✅ Comprehensive error handling with safe defaults
