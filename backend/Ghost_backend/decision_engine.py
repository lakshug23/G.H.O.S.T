from models import db, Rule, Action, Event, AuditLog, Customer
from datetime import datetime, timezone
import numpy as np
import joblib
import json
import time
import sys

# =====================================================================
# ML MODEL LOADING
# =====================================================================

MODELS_LOADED = False

try:
    xgb_model = joblib.load('xgboost_model.pkl')
    action_encoder = joblib.load('action_encoder.pkl')
    tier_encoder = joblib.load('tier_encoder.pkl')
    comm_encoder = joblib.load('comm_encoder.pkl')
    MODELS_LOADED = True
except FileNotFoundError:
    print("WARNING: ML models/encoders not found. Falling back to rules-only mode.")
    xgb_model = None
    action_encoder = None
    tier_encoder = None
    comm_encoder = None
    MODELS_LOADED = False


def get_current_time():
    """Get current time in HH:MM:SS format."""
    return datetime.now().strftime("%H:%M:%S")


def print_module_output(module_name, inputs, outputs):
    """
    Print module execution output in a clean, sequential format without emojis.
    Displays: [TIME] [MODULE_NAME] Inputs: {...}, Outputs: {...}
    """
    timestamp = get_current_time()
    print(f"\n[{timestamp}] [{module_name}]")
    print(f"  Input: {', '.join(f'{k}: {v}' for k, v in inputs.items())}")
    print(f"  Output: {', '.join(f'{k}: {v}' for k, v in outputs.items())}")
    sys.stdout.flush()  # Force flush for real-time output


def print_final_decision(final_action, decision_path):
    """
    Print final decision in a clean format without emojis.
    Displays: [TIME] Decision: ACTION (DECISION_PATH)
    """
    timestamp = get_current_time()
    print(f"\n[{timestamp}] Decision: {final_action} ({decision_path})")
    sys.stdout.flush()



def encode_communication_preference(comm_pref):
    """
    Safely encode communication preference for ML features.
    Supports 'message' by mapping to the closest encoder-supported label.
    Returns: (encoded_value, resolved_label_used_by_model)
    """
    requested = (comm_pref or 'message').strip().lower()

    if comm_encoder is None:
        return 0, requested

    try:
        available_labels = [str(c).lower() for c in getattr(comm_encoder, 'classes_', [])]
    except Exception:
        available_labels = []

    candidate_order = [requested]
    if requested == 'message':
        candidate_order.extend(['sms', 'phone', 'email'])

    for candidate in candidate_order:
        if available_labels and candidate not in available_labels:
            continue
        try:
            return comm_encoder.transform([candidate])[0], candidate
        except Exception:
            continue

    fallback_label = available_labels[0] if available_labels else 'email'
    try:
        return comm_encoder.transform([fallback_label])[0], fallback_label
    except Exception:
        return 0, fallback_label

# =====================================================================
# 5-MODULE DECISION PIPELINE
# =====================================================================

def log_module(module_name, inputs, outputs, status='success'):
    """
    Log a module execution with structured output + terminal-friendly formatting.
    Returns: { 'structured': {...}, 'terminal_line': "...", 'displayable': True }
    """
    structured = {
        'module': module_name,
        'status': status,
        'inputs': inputs,
        'outputs': outputs
    }
    
    terminal_line = f"[{module_name}] {status.upper()}"
    
    return {
        'structured': structured,
        'terminal_line': terminal_line,
        'displayable': True
    }


def module_1_event_ingestion(event_data):
    """
    Module 1: Event Ingestion - Validate and normalize event data.
    
    Input: event data dict
    Output: normalized event with computed severity score
    """
    inputs = {
        'event_type': event_data.get('event_type'),
        'delay_hours': event_data.get('delay_hours', 0),
        'severity': event_data.get('severity', 'low')
    }
    
    # Normalize severity to numeric score
    severity_map = {'low': 1, 'medium': 2, 'high': 3}
    severity_score = severity_map.get(event_data.get('severity', 'low'), 1)
    
    outputs = {
        'event_type': event_data.get('event_type'),
        'delay_hours': event_data.get('delay_hours', 0),
        'severity': event_data.get('severity', 'low'),
        'severity_score': severity_score,
        'status': 'valid'
    }
    
    return log_module('EVENT_INGESTION', inputs, outputs, 'success')


def module_2_friction_scoring(event_data, customer_history):
    """
    Module 2: Friction Scoring - Calculate friction/risk score 0-1.
    
    Formula: friction = base_severity + delay_penalty + history_penalty - recency_decay
    """
    delay_hours = event_data.get('delay_hours', 0)
    severity_score = {
        'low': 0.2,
        'medium': 0.5,
        'high': 0.8
    }.get(event_data.get('severity', 'low'), 0.2)
    
    # Delay penalty (capped at 0.5)
    delay_penalty = min(delay_hours * 0.01, 0.5)
    
    # History penalty: count of past incidents
    history_count = len(customer_history) if customer_history else 0
    history_penalty = min(history_count * 0.1, 0.3)
    
    # Recency decay: exponential decay of past events
    recency_penalty = 0
    if customer_history:
        now = datetime.now(timezone.utc)
        for hist_event in customer_history:
            event_time = hist_event.get('timestamp', now)
            if isinstance(event_time, datetime):
                # Make timezone-aware if naive
                if event_time.tzinfo is None:
                    event_time = event_time.replace(tzinfo=timezone.utc)
                days_ago = (now - event_time).days
            else:
                days_ago = 0
            recency_penalty += 0.2 * np.exp(-0.05 * max(0, days_ago))
    recency_penalty = min(recency_penalty, 0.4)
    
    # Calculate final friction score (0-1)
    friction_score = min(severity_score + delay_penalty + history_penalty - recency_penalty * 0.5, 1.0)
    friction_score = max(friction_score, 0.0)
    
    # Determine risk level
    if friction_score >= 0.7:
        risk_level = 'HIGH'
    elif friction_score >= 0.4:
        risk_level = 'MEDIUM'
    else:
        risk_level = 'LOW'
    
    inputs = {
        'delay_hours': delay_hours,
        'severity': event_data.get('severity'),
        'history_count': history_count
    }
    
    outputs = {
        'friction_score': round(friction_score, 2),
        'risk_level': risk_level,
        'severity_pts': round(severity_score, 2),
        'delay_pts': round(delay_penalty, 2),
        'history_pts': round(history_penalty, 2),
        'recency_decay': round(recency_penalty, 2)
    }
    
    return log_module('FRICTION_SCORING', inputs, outputs, 'success')


def module_3_customer_context(customer):
    """
    Module 3: Customer Context - Load customer profile and compute metrics.
    
    Returns: customer tier, LTV, tenure, communication preference, value segment
    """
    inputs = {
        'customer_id': customer.get('id'),
        'tier': customer.get('tier')
    }
    
    outputs = {
        'customer_id': customer.get('id'),
        'tier': customer.get('tier'),
        'ltv_score': customer.get('ltv_score', 0),
        'tenure_months': customer.get('tenure_months', 0),
        'communication_pref': customer.get('communication_preference', 'email'),
        'value_segment': 'HIGH' if customer.get('ltv_score', 0) > 1000 else 'MID' if customer.get('ltv_score', 0) > 500 else 'LOW'
    }
    
    return log_module('CUSTOMER_CONTEXT', inputs, outputs, 'success')


def module_4_rules_engine(friction_score, customer_tier, risk_level):
    """
    Module 4: Rules Engine - Apply deterministic rules based on risk x tier matrix.
    
    9-rule matrix:
    HIGH + Platinum   → refund (0.95 confidence)
    HIGH + Gold       → credit (0.90 confidence)
    HIGH + Silver     → email (0.70 confidence)
    MEDIUM + Platinum → credit (0.85 confidence)
    MEDIUM + Gold     → credit (0.75 confidence)
    MEDIUM + Silver   → email (0.60 confidence)
    LOW + *           → email (0.50 confidence)
    """
    
    inputs = {
        'friction_score': round(friction_score, 2),
        'risk_level': risk_level,
        'customer_tier': customer_tier
    }
    
    # Rules matrix
    rule_key = f"{risk_level}_{customer_tier}"
    rules_map = {
        'HIGH_Platinum': {'action': 'refund', 'confidence': 0.95},
        'HIGH_Gold': {'action': 'credit', 'confidence': 0.90},
        'HIGH_Silver': {'action': 'do_nothing', 'confidence': 0.70},
        'MEDIUM_Platinum': {'action': 'credit', 'confidence': 0.85},
        'MEDIUM_Gold': {'action': 'credit', 'confidence': 0.75},
        'MEDIUM_Silver': {'action': 'do_nothing', 'confidence': 0.60},
        'LOW_Platinum': {'action': 'do_nothing', 'confidence': 0.50},
        'LOW_Gold': {'action': 'do_nothing', 'confidence': 0.50},
        'LOW_Silver': {'action': 'do_nothing', 'confidence': 0.50},
    }
    
    rule_result = rules_map.get(rule_key, {'action': 'do_nothing', 'confidence': 0.5})
    
    outputs = {
        'rule_key': rule_key,
        'rule_matched': True,
        'action': rule_result['action'],
        'rule_confidence': rule_result['confidence']
    }
    
    return log_module('RULES_ENGINE', inputs, outputs, 'success')


def module_5_decision_engine(rule_action, rule_confidence, features):
    """
    Module 5: Decision Engine - ML prediction with conflict resolution.
    
    Decision paths:
    - RULE_CONFIRMED: ML agrees with rule or predicts higher risk
    - RULE_OVERRIDDEN: ML predicts lower risk, confidence > rule
    - ML_FALLBACK: ML model unavailable
    """
    
    inputs = {
        'rule_action': rule_action,
        'rule_confidence': rule_confidence,
        'model_available': MODELS_LOADED
    }
    
    # Try ML prediction
    ml_action = None
    ml_confidence = 0
    churn_probability = 0
    decision_path = 'ML_FALLBACK'
    
    if MODELS_LOADED and xgb_model is not None:
        try:
            # Prepare feature vector (7 features to match training)
            X = np.array([features[:7]])
            churn_probability = float(xgb_model.predict_proba(X)[0][1])
            
            # Map churn probability to action
            if churn_probability > 0.7:
                ml_action = 'refund'
                ml_confidence = min(churn_probability, 1.0)
            elif churn_probability > 0.5:
                ml_action = 'credit'
                ml_confidence = min(churn_probability, 1.0)
            else:
                ml_action = 'do_nothing'
                ml_confidence = 0.5
            
            # Conflict resolution
            if ml_action == rule_action:
                decision_path = 'RULE_CONFIRMED'
            elif ml_confidence > rule_confidence:
                decision_path = 'RULE_OVERRIDDEN'
                rule_action = ml_action  # Use ML prediction
            else:
                decision_path = 'RULE_CONFIRMED'
        
        except Exception as e:
            timestamp = get_current_time()
            print(f"[{timestamp}] WARNING: ML prediction failed: {str(e)}")
            sys.stdout.flush()
            decision_path = 'ML_FALLBACK'
    
    outputs = {
        'final_action': rule_action,
        'decision_path': decision_path,
        'churn_probability': round(churn_probability, 2),
        'ml_confidence': round(ml_confidence, 2) if ml_confidence else 0,
        'rule_confidence': rule_confidence
    }
    
    return log_module('DECISION_ENGINE', inputs, outputs, 'success')


# =====================================================================
# ORCHESTRATOR
# =====================================================================

def predict_decision(customer, event_data, customer_history=None, use_fallback=False):
    """
    Main orchestrator: Execute all 5 modules sequentially.
    
    Returns: {
        'success': bool,
        'final_decision': action_name,
        'decision_path': RULE_CONFIRMED | RULE_OVERRIDDEN | ML_FALLBACK,
        'churn_probability': float,
        'customer_id': customer_id,
        'module_logs': [log1, log2, ..., log5]
    }
    """
    
    module_logs = []
    
    try:
        # MODULE 1: Event Ingestion
        log1 = module_1_event_ingestion(event_data)
        module_logs.append(log1)
        
        # MODULE 2: Friction Scoring
        log2 = module_2_friction_scoring(event_data, customer_history or [])
        module_logs.append(log2)
        friction_score = log2['structured']['outputs']['friction_score']
        risk_level = log2['structured']['outputs']['risk_level']
        
        # MODULE 3: Customer Context
        log3 = module_3_customer_context(customer)
        module_logs.append(log3)
        customer_tier = customer.get('tier', 'Silver')
        
        # MODULE 4: Rules Engine
        log4 = module_4_rules_engine(friction_score, customer_tier, risk_level)
        module_logs.append(log4)
        rule_action = log4['structured']['outputs']['action']
        rule_confidence = log4['structured']['outputs']['rule_confidence']
        
        # MODULE 5: Decision Engine
        requested_comm_pref = customer.get('communication_preference', 'message')
        encoded_comm_pref, model_comm_pref = encode_communication_preference(requested_comm_pref)

        # Build features array for ML (7 features to match training data)
        features = [
            tier_encoder.transform([customer_tier])[0] if tier_encoder else 0,
            event_data.get('delay_hours', 0),
            len(customer_history or []),
            customer.get('ltv_score', 0),
            customer.get('tenure_months', 0),
            encoded_comm_pref,
            friction_score
        ]
        
        log5 = module_5_decision_engine(rule_action, rule_confidence, features)
        module_logs.append(log5)
        log5['structured']['inputs']['communication_preference'] = requested_comm_pref
        log5['structured']['outputs']['model_communication_preference'] = model_comm_pref
        final_action = log5['structured']['outputs']['final_action']
        decision_path = log5['structured']['outputs']['decision_path']
        churn_probability = log5['structured']['outputs']['churn_probability']
        
        return {
            'success': True,
            'final_decision': final_action,
            'decision_path': decision_path,
            'churn_probability': churn_probability,
            'customer_id': customer.get('id'),
            'module_logs': module_logs
        }
    
    except Exception as e:
        return {
            'success': False,
            'error': str(e),
            'module_logs': module_logs
        }


def predict_decision_stream(customer, event_data, customer_history=None, use_fallback=False):
    """
    Streaming version: Execute modules sequentially and yield after each completion.
    Yields: (event_type, data) tuples for SSE streaming
    """
    
    try:
        # MODULE 1: Event Ingestion
        log1 = module_1_event_ingestion(event_data)
        print_module_output('Event Ingestion (Module 1)', log1['structured']['inputs'], log1['structured']['outputs'])
        yield ('module_complete', log1)
        
        # MODULE 2: Friction Scoring
        log2 = module_2_friction_scoring(event_data, customer_history or [])
        friction_score = log2['structured']['outputs']['friction_score']
        risk_level = log2['structured']['outputs']['risk_level']
        print_module_output('Friction Scoring (Module 2)', log2['structured']['inputs'], log2['structured']['outputs'])
        yield ('module_complete', log2)
        
        # MODULE 3: Customer Context
        log3 = module_3_customer_context(customer)
        customer_tier = customer.get('tier', 'Silver')
        print_module_output('Customer Context (Module 3)', log3['structured']['inputs'], log3['structured']['outputs'])
        yield ('module_complete', log3)
        
        # MODULE 4: Rules Engine
        log4 = module_4_rules_engine(friction_score, customer_tier, risk_level)
        rule_action = log4['structured']['outputs']['action']
        rule_confidence = log4['structured']['outputs']['rule_confidence']
        print_module_output('Rules Engine (Module 4)', log4['structured']['inputs'], log4['structured']['outputs'])
        yield ('module_complete', log4)
        
        # MODULE 5: Decision Engine
        requested_comm_pref = customer.get('communication_preference', 'message')
        encoded_comm_pref, model_comm_pref = encode_communication_preference(requested_comm_pref)

        features = [
            tier_encoder.transform([customer_tier])[0] if tier_encoder else 0,
            event_data.get('delay_hours', 0),
            len(customer_history or []),
            customer.get('ltv_score', 0),
            customer.get('tenure_months', 0),
            encoded_comm_pref,
            friction_score
        ]
        
        log5 = module_5_decision_engine(rule_action, rule_confidence, features)
        log5['structured']['inputs']['communication_preference'] = requested_comm_pref
        log5['structured']['outputs']['model_communication_preference'] = model_comm_pref
        final_action = log5['structured']['outputs']['final_action']
        decision_path = log5['structured']['outputs']['decision_path']
        churn_probability = log5['structured']['outputs']['churn_probability']
        print_module_output('Decision Engine (Module 5)', log5['structured']['inputs'], log5['structured']['outputs'])
        yield ('module_complete', log5)
        
        # Final decision
        print_final_decision(final_action, decision_path)
        
        yield ('decision_complete', {
            'final_decision': final_action,
            'decision_path': decision_path,
            'churn_probability': churn_probability,
            'customer_id': customer.get('id')
        })
        
    except Exception as e:
        timestamp = get_current_time()
        print(f"\n[{timestamp}] ERROR: {str(e)}")
        sys.stdout.flush()
        yield ('error', {'error': str(e)})


def process_event(event_id):
    """
    Legacy wrapper for database compatibility.
    Fetch event from DB and run predict_decision.
    """
    event = Event.query.get(event_id)
    if not event:
        return {'error': 'Event not found'}
    
    customer = Customer.query.get(event.customer_id)
    if not customer:
        return {'error': 'Customer not found'}
    
    customer_dict = {
        'id': customer.id,
        'tier': customer.tier,
        'ltv_score': customer.ltv_score if hasattr(customer, 'ltv_score') else 0,
        'tenure_months': customer.tenure_months if hasattr(customer, 'tenure_months') else 0,
        'communication_preference': customer.communication_preference
    }
    
    event_dict = {
        'event_type': event.event_type,
        'delay_hours': event.delay_hours if hasattr(event, 'delay_hours') else 0,
        'severity': 'high'
    }
    
    result = predict_decision(
        customer=customer_dict,
        event_data=event_dict,
        customer_history=[],
        use_fallback=False
    )
    
    return result