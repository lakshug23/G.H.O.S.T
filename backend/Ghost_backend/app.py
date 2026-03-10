from flask import Flask, request, jsonify, Response, stream_with_context
from flask_cors import CORS
from config import Config
from models import db, Customer, Event, Rule, Action, AuditLog
from auth import require_auth
from decision_engine import process_event, predict_decision, predict_decision_stream, MODELS_LOADED, get_current_time
from twilio_service import send_action_notification
from bolna_service import create_call_agent
from email_service import send_email_notification
from log_streaming import send_log, clear_log_queue, get_log_queue
from datetime import datetime, timedelta, timezone
import math
import json
import os
import sys
import queue

app = Flask(__name__)
app.config.from_object(Config)
CORS(app)
db.init_app(app)

# Create tables (in production use migrations)
with app.app_context():
    db.create_all()


def format_notification_response(notification_result: dict) -> dict:
    """
    Format notification result with acknowledgment message for API response.
    Adds human-readable acknowledgment to the response.
    Handles both Twilio messages and Bolna.ai calls.
    """
    timestamp = get_current_time()
    
    if notification_result.get('success'):
        # Check if it's a call (Bolna) or message (Twilio)
        if notification_result.get('call_id'):
            response_message = f"Call connected successfully with {notification_result.get('customer_name', 'customer')} via AI Voice Agent"
        elif notification_result.get('channel') == 'email':
            response_message = f"Email sent successfully to {notification_result.get('customer_email', 'customer email')}"
        else:
            response_message = f"Message sent successfully to {notification_result.get('customer_name', 'customer')} via {notification_result.get('channel', 'whatsapp').upper()}"
    elif notification_result.get('status') == 'skipped':
        response_message = f"Notification not sent: {notification_result.get('reason', 'Communication preference not set')}"
    else:
        response_message = f"Failed to send notification: {notification_result.get('error', 'Unknown error')}"
    
    return {
        **notification_result,
        'api_response': {
            'timestamp': timestamp,
            'message': response_message,
            'message_sid': notification_result.get('message_sid'),
            'call_id': notification_result.get('call_id'),
            'channel': notification_result.get('channel'),
            'status_code': 'success' if notification_result.get('success') else 'failed'
        }
    }


def resolve_customer_display_name(customer, customer_name=None):
    """
    Resolve a clean customer name for outbound notifications.
    Prefers explicit `customer_name`; avoids sending placeholder names like
    "Template Customer - ..." to end users.
    """
    if customer_name and str(customer_name).strip():
        return str(customer_name).strip()

    raw_name = customer.name if hasattr(customer, 'name') else customer.get('name', 'Customer')
    if not raw_name:
        return 'Customer'

    normalized = str(raw_name).strip()
    if normalized.lower().startswith('template customer'):
        return 'Customer'
    return normalized


def trigger_final_decision_notification(customer, final_action, communication_pref, phone_number=None, order_details=None, customer_name=None):
    """
    Trigger outbound communication when final decision is available.
    Routes to Twilio SMS/WhatsApp for 'message'/'email', or Bolna.ai for 'phone'.
    Returns formatted response with acknowledgment.
    """
    # Use appropriate defaults based on communication preference
    if communication_pref == 'phone':
        resolved_phone = phone_number or os.environ.get('BOLNA_DEFAULT_PHONE') or os.environ.get('TWILIO_TEST_TO')
    else:
        resolved_phone = phone_number or os.environ.get('TWILIO_TEST_TO')
    
    if not resolved_phone:
        return {
            'success': False,
            'status': 'skipped',
            'reason': 'No phone_number provided and TWILIO_TEST_TO not set',
            'api_response': {
                'timestamp': get_current_time(),
                'message': 'No phone number available for delivery',
                'status_code': 'failed'
            }
        }

    resolved_customer_name = resolve_customer_display_name(customer, customer_name)
    
    # Route based on communication preference
    if communication_pref == 'phone':
        # Use Bolna.ai for phone calls
        result = create_call_agent(
            customer_name=resolved_customer_name,
            customer_phone=resolved_phone,
            action=final_action,
            amount=_get_action_amount(final_action)
        )
    elif communication_pref == 'email':
        # Use Apps Script endpoint for email
        customer_email = (
            (order_details or {}).get('customer_email')
            or (customer.email if hasattr(customer, 'email') else customer.get('email'))
            or ''
        )
        order_id = (order_details or {}).get('order_id') or f"ORD-{datetime.now().strftime('%Y%m%d%H%M%S')}"
        result = send_email_notification(
            customer_email=customer_email,
            customer_name=resolved_customer_name,
            order_id=order_id,
            flag=(order_details or {}).get('flag') or (final_action or 'manual')
        )
    else:
        # Use Twilio for SMS/WhatsApp messages (default for 'message' and 'email')
        result = send_action_notification(
            customer_phone=resolved_phone,
            customer_name=resolved_customer_name,
            action_type=final_action,
            communication_pref=communication_pref,
            order_details=order_details,
            channel='whatsapp'
        )
    
    return format_notification_response(result)


def _get_action_amount(action_type: str) -> str:
    """Get the amount for the action (for voice call scripts)."""
    amount_map = {
        'credit': '₹800',
        'refund': 'full refund',
        'email': 'support resources',
        'do_nothing': 'N/A'
    }
    return amount_map.get(action_type, 'support assistance')


# =====================================================================
# SYSTEM METRICS ENDPOINTS
# =====================================================================
@app.route('/api/metrics/system-shock', methods=['GET'])
@require_auth
def get_system_shock_index():
    now = datetime.now(timezone.utc)
    last_hour = now - timedelta(hours=1)
    last_24_hours = now - timedelta(hours=24)

    events_last_hour = Event.query.filter(Event.timestamp >= last_hour).count()
    events_last_24 = Event.query.filter(Event.timestamp >= last_24_hours).count()
    avg_hourly_baseline = (events_last_24 / 24.0) if events_last_24 > 0 else 1.0
    shock_ratio = events_last_hour / avg_hourly_baseline
    kappa_aggressiveness = 2.5 
    lambda_penalty = max(0.0, kappa_aggressiveness * (shock_ratio - 1.5))

    return jsonify({
        'timestamp': now.isoformat(),
        'events_last_hour': events_last_hour,
        'avg_hourly_baseline': round(avg_hourly_baseline, 2),
        'shock_ratio': round(shock_ratio, 2),
        'lambda_shadow_price': round(lambda_penalty, 4),
        'system_status': 'CRITICAL' if lambda_penalty > 1.0 else 'NOMINAL'
    })


# =====================================================================
# CUSTOMER ENDPOINTS
# =====================================================================
@app.route('/api/customers/<int:customer_id>', methods=['GET'])
@require_auth
def get_customer(customer_id):
    customer = db.session.get(Customer, customer_id)
    if not customer:
        return jsonify({'error': 'Customer not found'}), 404

    past_actions = db.session.query(Action, Event).join(Event).filter(
        Event.customer_id == customer_id,
        Action.status == 'success'
    ).all()

    fatigue_score = 0.0
    k_decay = 0.02
    now = datetime.now(timezone.utc)

    for action, event in past_actions:
        delta_hours = (now - action.executed_at).total_seconds() / 3600.0
        fatigue_score += math.exp(-k_decay * delta_hours)

    return jsonify({
        'id': customer.id,
        'name': customer.name,
        'email': customer.email,
        'tier': customer.tier,
        'ltv_score': customer.ltv_score,
        'communication_preference': customer.communication_preference,
        'realtime_fatigue_index': round(fatigue_score, 4)
    })


@app.route('/api/customers', methods=['GET'])
@require_auth
def get_customers():
    customers = Customer.query.all()
    return jsonify([{
        'id': c.id,
        'name': c.name,
        'email': c.email,
        'tier': c.tier,
        'ltv_score': c.ltv_score,
        'communication_preference': c.communication_preference
    } for c in customers])


# =====================================================================
# EVENT ENDPOINTS
# =====================================================================
@app.route('/api/events', methods=['GET'])
@require_auth
def get_events():
    events = Event.query.order_by(Event.timestamp.desc()).limit(50).all()
    result = []
    for e in events:
        result.append({
            'id': e.id,
            'order_id': e.order_id,
            'customer_id': e.customer_id,
            'event_type': e.event_type,
            'delay_hours': e.delay_hours,
            'severity': e.severity,
            'timestamp': e.timestamp.isoformat(),
            'processed': e.processed,
            'actions': [{'id': a.id, 'type': a.action_type} for a in e.actions]
        })
    return jsonify(result)


@app.route('/api/events', methods=['POST'])
@require_auth
def create_event():
    data = request.get_json()
    required = ['order_id', 'customer_id', 'event_type']
    if not all(k in data for k in required):
        return jsonify({'error': 'Missing required fields'}), 400

    customer = db.session.get(Customer, data['customer_id'])
    if not customer:
        return jsonify({'error': 'Customer not found'}), 404

    event = Event(
        order_id=data['order_id'],
        customer_id=data['customer_id'],
        event_type=data['event_type'],
        delay_hours=data.get('delay_hours', 0.0),
        severity=data.get('severity', 'medium'),
        timestamp=datetime.now(timezone.utc),
        processed=False
    )
    db.session.add(event)
    db.session.commit()

    result = process_event(event.id)

    notification = {
        'success': False,
        'status': 'skipped',
        'reason': 'Final decision unavailable'
    }
    if result.get('success'):
        notification = trigger_final_decision_notification(
            customer=customer,
            final_action=result.get('final_decision', 'do_nothing'),
            communication_pref=customer.communication_preference,
            phone_number=data.get('phone_number'),
            order_details={'order_id': data.get('order_id')}
        )

    return jsonify({
        'event_id': event.id,
        'status': 'created and processed',
        'decision': result,
        'notification': notification
    }), 201


# =====================================================================
# RULE ENDPOINTS
# =====================================================================
@app.route('/api/rules', methods=['GET'])
@require_auth
def get_rules():
    rules = Rule.query.order_by(Rule.priority).all()
    return jsonify([{
        'id': r.id,
        'name': r.name,
        'priority': r.priority,
        'conditions': r.conditions,
        'action_type': r.action_type,
        'action_params': r.action_params,
        'is_active': r.is_active
    } for r in rules])


@app.route('/api/rules', methods=['POST'])
@require_auth
def create_rule():
    data = request.get_json()
    required = ['name', 'conditions', 'action_type', 'action_params']
    if not all(k in data for k in required):
        return jsonify({'error': 'Missing required fields'}), 400

    rule = Rule(
        name=data['name'],
        priority=data.get('priority', 100),
        conditions=data['conditions'],
        action_type=data['action_type'],
        action_params=data['action_params'],
        is_active=data.get('is_active', True)
    )
    db.session.add(rule)
    db.session.commit()
    return jsonify({'id': rule.id, 'message': 'Rule created'}), 201


@app.route('/api/rules/<int:rule_id>', methods=['PUT'])
@require_auth
def update_rule(rule_id):
    rule = db.session.get(Rule, rule_id)
    if not rule:
        return jsonify({'error': 'Rule not found'}), 404
    data = request.get_json()
    rule.name = data.get('name', rule.name)
    rule.priority = data.get('priority', rule.priority)
    rule.conditions = data.get('conditions', rule.conditions)
    rule.action_type = data.get('action_type', rule.action_type)
    rule.action_params = data.get('action_params', rule.action_params)
    rule.is_active = data.get('is_active', rule.is_active)
    db.session.commit()
    return jsonify({'message': 'Rule updated'})


# =====================================================================
# AUDIT ENDPOINTS
# =====================================================================
@app.route('/api/audit', methods=['GET'])
@require_auth
def get_audit():
    logs = AuditLog.query.order_by(AuditLog.id.desc()).limit(100).all()
    return jsonify([{
        'id': l.id,
        'previous_hash': l.previous_hash,
        'timestamp': l.timestamp.isoformat(),
        'data': l.data,
        'hash': l.hash
    } for l in logs])


@app.route('/api/audit/verify', methods=['POST'])
@require_auth
def verify_audit():
    logs = AuditLog.query.order_by(AuditLog.id).all()
    valid = True
    for i, log in enumerate(logs):
        if i == 0:
            expected_prev = '0'*64
        else:
            expected_prev = logs[i-1].hash
        if log.previous_hash != expected_prev:
            valid = False
            break
        computed = AuditLog.compute_hash(log.previous_hash, log.timestamp, log.data)
        if computed != log.hash:
            valid = False
            break
    return jsonify({'valid': valid})


# =====================================================================
# ACTION ENDPOINTS
# =====================================================================
@app.route('/api/actions', methods=['GET'])
@require_auth
def get_actions():
    actions = Action.query.order_by(Action.executed_at.desc()).limit(50).all()
    return jsonify([{
        'id': a.id,
        'event_id': a.event_id,
        'rule_id': a.rule_id,
        'action_type': a.action_type,
        'action_params': a.action_params,
        'executed_at': a.executed_at.isoformat(),
        'status': a.status
    } for a in actions])


# =====================================================================
# SIMULATION ENDPOINT: /api/simulate-scenario
# =====================================================================
@app.route('/api/simulate-scenario', methods=['POST'])
def simulate_scenario():
    """Execute decision pipeline with 5-module flow and return trace for frontend."""
    data = request.get_json()
    scenario_id = data.get('scenario_id')
    
    if not scenario_id:
        return jsonify({'error': 'scenario_id required'}), 400
    
    # Map scenario_id to customer ID in database
    customer_id = scenario_id
    customer = db.session.get(Customer, customer_id)
    
    if not customer:
        return jsonify({'error': f'Customer {customer_id} not found in database'}), 404
    
    selected_comm_pref = str(data.get('communication_preference', customer.communication_preference or 'message')).strip().lower()
    if selected_comm_pref not in ('message', 'email', 'phone'):
        selected_comm_pref = customer.communication_preference or 'message'

    scenario = {
        'customer': {
            'id': customer.id,
            'tier': customer.tier,
            'ltv_score': customer.ltv_score,
            'tenure_months': 12,
            'communication_preference': selected_comm_pref
        },
        'event': {'event_type': 'delay', 'delay_hours': 24, 'severity': 'medium'},
        'history': []
    }
    
    # Get recent event if exists
    recent_event = Event.query.filter_by(customer_id=customer_id).order_by(Event.timestamp.desc()).first()
    if recent_event:
        scenario['event'] = {
            'event_type': recent_event.event_type,
            'delay_hours': recent_event.delay_hours,
            'severity': recent_event.severity
        }
    
    history = Event.query.filter_by(customer_id=customer_id).all()
    history_with_tz = []
    for e in history:
        # Make timestamp timezone-aware if it's naive
        ts = e.timestamp
        if ts and ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        history_with_tz.append({'timestamp': ts})
    scenario['history'] = history_with_tz
    
    # Call the decision engine pipeline
    result = predict_decision(
        customer=scenario['customer'],
        event_data=scenario['event'],
        customer_history=scenario['history'],
        use_fallback=False
    )

    notification = {
        'success': False,
        'status': 'skipped',
        'reason': 'Final decision unavailable'
    }
    if result.get('success'):
        notification = trigger_final_decision_notification(
            customer=customer,
            final_action=result.get('final_decision', 'do_nothing'),
            communication_pref=selected_comm_pref,
            phone_number=data.get('phone_number'),
            order_details={'scenario_id': scenario_id}
        )

    # Convert module logs to trace format for frontend
    trace = []
    
    if result.get('success'):
        module_logs = result.get('module_logs', [])
        
        for idx, log in enumerate(module_logs):
            structured = log.get('structured', {})
            
            trace_entry = {
                'module': structured.get('module', f'Module {idx}'),
                'title': f"{structured.get('module', f'Module {idx}')} Stage",
                'params': str(structured.get('inputs', {})),
                'details': str(structured.get('outputs', {}))
            }
            
            # Add decision to the last module
            if idx == len(module_logs) - 1:
                trace_entry['decision'] = result.get('final_decision', 'do_nothing').title()
            
            trace.append(trace_entry)
    else:
        # Error case
        trace.append({
            'module': 'Error',
            'title': 'Pipeline Execution Failed',
            'params': 'N/A',
            'details': result.get('error', 'Unknown error'),
            'decision': 'email'
        })

    return jsonify({
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'trace': trace,
        'notification': notification
    })


# =====================================================================
# SSE STREAMING ENDPOINT: /api/simulate-scenario-stream
# =====================================================================
@app.route('/api/simulate-scenario-stream', methods=['GET', 'POST'])
def simulate_scenario_stream():
    """SSE endpoint for streaming decision engine execution in real-time."""
    
    # Get parameters from request
    if request.method == 'GET':
        scenario_id = request.args.get('scenario_id', type=int)
        phone_number = request.args.get('phone_number')
        communication_preference = request.args.get('communication_preference')
    else:
        data = request.get_json() or {}
        scenario_id = data.get('scenario_id')
        phone_number = data.get('phone_number')
        communication_preference = data.get('communication_preference')
    
    def stream_generator():
        # Map scenario_id to actual customer IDs in database
        # Scenario 1 -> Customer ID 1, Scenario 2 -> Customer ID 2, etc.
        customer_id = scenario_id
        
        customer = db.session.get(Customer, customer_id)
        if not customer:
            yield f"event: error\ndata: {json.dumps({'error': f'Customer {customer_id} not found in database'})}\n\n"
            return
        
        customer_data = {
            'id': customer.id,
            'tier': customer.tier,
            'ltv_score': customer.ltv_score,
            'tenure_months': 12,
            'communication_preference': (
                str(communication_preference).strip().lower()
                if communication_preference and str(communication_preference).strip().lower() in ('message', 'email', 'phone')
                else customer.communication_preference
            )
        }
        
        # Get most recent event for this customer
        recent_event = Event.query.filter_by(customer_id=customer_id).order_by(Event.timestamp.desc()).first()
        if recent_event:
            event_data = {
                'event_type': recent_event.event_type,
                'delay_hours': recent_event.delay_hours,
                'severity': recent_event.severity
            }
        else:
            # No events found, use default
            event_data = {'event_type': 'delay', 'delay_hours': 24, 'severity': 'medium'}
        
        # Get customer history
        history = Event.query.filter_by(customer_id=customer_id).all()
        customer_history = []
        for e in history:
            # Make timestamp timezone-aware if it's naive
            ts = e.timestamp
            if ts and ts.tzinfo is None:
                ts = ts.replace(tzinfo=timezone.utc)
            customer_history.append({'timestamp': ts})
        
        # Send start event
        yield f"event: start\ndata: {json.dumps({'timestamp': datetime.now(timezone.utc).isoformat()})}\n\n"
        
        # Stream each module as it completes
        for event_type, data in predict_decision_stream(
            customer=customer_data,
            event_data=event_data,
            customer_history=customer_history,
            use_fallback=False
        ):
            if event_type == 'module_complete':
                structured = data.get('structured', {})
                module_output = {
                    'module': structured.get('module'),
                    'status': structured.get('status'),
                    'inputs': structured.get('inputs', {}),
                    'outputs': structured.get('outputs', {}),
                    'terminal_line': data.get('terminal_line')
                }
                yield f"event: module_complete\ndata: {json.dumps(module_output)}\n\n"
            
            elif event_type == 'decision_complete':
                comm_pref = customer_data.get('communication_preference', customer.communication_preference)
                notification = trigger_final_decision_notification(
                    customer=customer,
                    final_action=data.get('final_decision', 'do_nothing'),
                    communication_pref=comm_pref,
                    phone_number=phone_number,
                    order_details={'scenario_id': scenario_id}
                )
                data['notification'] = notification
                yield f"event: decision_complete\ndata: {json.dumps(data)}\n\n"
            
            elif event_type == 'error':
                yield f"event: error\ndata: {json.dumps(data)}\n\n"
    
    return Response(stream_with_context(stream_generator()), mimetype='text/event-stream', headers={
        'Cache-Control': 'no-cache',
        'X-Accel-Buffering': 'no'
    })

# =====================================================================
# SCENARIO TEMPLATES ENDPOINT: /api/scenarios/templates
# =====================================================================
@app.route('/api/scenarios/templates', methods=['GET'])
@require_auth
def get_scenario_templates():
    """
    Returns available scenario templates with default values.
    These templates are driven by the ML models and decision engine.
    """
    templates = [
        {
            "id": 1,
            "name": "Standard Incident",
            "description": "High LTV, Normal Velocity",
            "model_type": "delay_detection",
            "defaults": {
                "event_type": "delay",
                "severity": "medium",
                "delay_hours": 24,
                "tier": "Gold",
                "ltv_score": 8200,
                "tenure_months": 12,
                "communication_preference": "message",
                "past_issues": 1
            },
            "constraints": {
                "delay_hours": {"min": 0, "max": 168, "unit": "hours"},
                "ltv_score": {"min": 500, "max": 15000, "unit": "currency"},
                "tenure_months": {"min": 1, "max": 240, "unit": "months"},
                "past_issues": {"min": 0, "max": 20, "unit": "count"},
                "severity": {"options": ["low", "medium", "high"]},
                "communication_preference": {"options": ["message", "email", "phone"]}
            }
        },
        {
            "id": 2,
            "name": "Systemic Crisis",
            "description": "Blizzard: 10k Packages Delayed",
            "model_type": "damage_assessment",
            "defaults": {
                "event_type": "damage",
                "severity": "high",
                "delay_hours": 0,
                "tier": "Platinum",
                "ltv_score": 14000,
                "tenure_months": 36,
                "communication_preference": "message",
                "past_issues": 0
            },
            "constraints": {
                "delay_hours": {"min": 0, "max": 168, "unit": "hours"},
                "ltv_score": {"min": 500, "max": 15000, "unit": "currency"},
                "tenure_months": {"min": 1, "max": 240, "unit": "months"},
                "past_issues": {"min": 0, "max": 20, "unit": "count"},
                "severity": {"options": ["low", "medium", "high"]},
                "communication_preference": {"options": ["message", "email", "phone"]}
            }
        },
        {
            "id": 3,
            "name": "Fraud Suspicion",
            "description": "Low LTV, High Return Rate Anomaly",
            "model_type": "engagement_tracking",
            "defaults": {
                "event_type": "engagement_drop",
                "severity": "low",
                "delay_hours": 2,
                "tier": "Bronze",
                "ltv_score": 1500,
                "tenure_months": 2,
                "communication_preference": "message",
                "past_issues": 0
            },
            "constraints": {
                "delay_hours": {"min": 0, "max": 168, "unit": "hours"},
                "ltv_score": {"min": 500, "max": 15000, "unit": "currency"},
                "tenure_months": {"min": 1, "max": 240, "unit": "months"},
                "past_issues": {"min": 0, "max": 20, "unit": "count"},
                "severity": {"options": ["low", "medium", "high"]},
                "communication_preference": {"options": ["message", "email", "phone"]}
            }
        },
        {
            "id": 4,
            "name": "Custom Scenario Builder",
            "description": "Create a custom scenario with full control over all parameters",
            "model_type": "custom",
            "defaults": {
                "event_type": "delay",
                "severity": "medium",
                "delay_hours": 12,
                "tier": "Silver",
                "ltv_score": 5000,
                "tenure_months": 6,
                "communication_preference": "message",
                "past_issues": 1
            },
            "constraints": {
                "event_type": {"options": ["delay", "damage", "misroute", "complaint", "engagement_drop"]},
                "delay_hours": {"min": 0, "max": 168, "unit": "hours"},
                "ltv_score": {"min": 500, "max": 15000, "unit": "currency"},
                "tenure_months": {"min": 1, "max": 240, "unit": "months"},
                "past_issues": {"min": 0, "max": 20, "unit": "count"},
                "severity": {"options": ["low", "medium", "high"]},
                "tier": {"options": ["Bronze", "Silver", "Gold", "Platinum"]},
                "communication_preference": {"options": ["message", "email", "phone"]}
            }
        }
    ]
    
    return jsonify({
        'templates': templates,
        'timestamp': datetime.now(timezone.utc).isoformat(),
        'info': 'Scenario templates driven by trained ML models and decision engine'
    })


# =====================================================================
# SCENARIO PROCESSING ENDPOINT: /api/scenarios/process
# =====================================================================
@app.route('/api/scenarios/process', methods=['POST'])
@require_auth
def process_custom_scenario():
    """
    Process a custom scenario with user-provided parameters.
    This is the main entry point for user-defined scenarios.
    """
    data = request.get_json()
    
    # Validate required fields
    required_fields = ['event_type', 'severity', 'delay_hours', 'tier', 'ltv_score', 
                      'tenure_months', 'communication_preference', 'past_issues']
    
    missing_fields = [f for f in required_fields if f not in data]
    if missing_fields:
        return jsonify({'error': f'Missing fields: {missing_fields}'}), 400
    
    # Create a mock customer in database if needed for processing
    # Using customer_id=999 + template name hash as a temporary ID
    template_name = data.get('template_name', 'custom')
    custom_customer_name = data.get('customer_name')
    customer_email = data.get('customer_email')
    order_id = data.get('order_id')
    customer_id = 999 + hash(template_name) % 100
    normalized_email = str(customer_email).strip().lower() if customer_email else None
    
    # Resolve customer by email first (email is unique), then fallback to template customer_id
    customer = Customer.query.filter_by(email=normalized_email).first() if normalized_email else None
    if not customer:
        customer = db.session.get(Customer, customer_id)

    # Check if customer exists, create if not
    if not customer:
        customer = Customer(
            id=customer_id,
            name=(custom_customer_name or f"Template Customer - {template_name}"),
            email=(normalized_email or f"template-{customer_id}@ghost.local"),
            tier=data.get('tier', 'Silver'),
            ltv_score=data.get('ltv_score', 5000),
            communication_preference=data.get('communication_preference', 'message')
        )
        db.session.add(customer)
        db.session.commit()
    else:
        # Update customer with latest form values
        if custom_customer_name and str(custom_customer_name).strip():
            customer.name = str(custom_customer_name).strip()
        if normalized_email and customer.email != normalized_email:
            # Avoid unique email collisions by switching to existing owner if present
            owner = Customer.query.filter_by(email=normalized_email).first()
            if owner and owner.id != customer.id:
                customer = owner
            else:
                customer.email = normalized_email
        customer.tier = data.get('tier', 'Silver')
        customer.ltv_score = data.get('ltv_score', 5000)
        customer.communication_preference = data.get('communication_preference', 'message')
        db.session.commit()
    
    # Build scenario from user inputs
    scenario = {
        'customer': {
            'id': customer.id,
            'tier': data.get('tier', 'Silver'),
            'ltv_score': float(data.get('ltv_score', 5000)),
            'tenure_months': int(data.get('tenure_months', 6)),
            'communication_preference': data.get('communication_preference', 'message')
        },
        'event': {
            'event_type': data.get('event_type', 'delay'),
            'delay_hours': float(data.get('delay_hours', 0)),
            'severity': data.get('severity', 'medium')
        },
        'history': []
    }
    
    # Add past issues to history
    for i in range(int(data.get('past_issues', 0))):
        scenario['history'].append({
            'timestamp': datetime.now(timezone.utc) - timedelta(days=30-i*5)
        })
    
    # Execute decision pipeline
    result = predict_decision(
        customer=scenario['customer'],
        event_data=scenario['event'],
        customer_history=scenario['history'],
        use_fallback=False
    )

    notification = {
        'success': False,
        'status': 'skipped',
        'reason': 'Final decision unavailable'
    }
    if result.get('success'):
        comm_pref = scenario['customer'].get('communication_preference', 'message')
        notification = trigger_final_decision_notification(
            customer=customer,
            final_action=result.get('final_decision', 'do_nothing'),
            communication_pref=comm_pref,
            phone_number=data.get('phone_number'),
            order_details={
                'template_name': template_name,
                'order_id': order_id,
                'customer_email': customer_email,
                'flag': scenario['event'].get('event_type')
            },
            customer_name=custom_customer_name
        )
    
    # Convert module logs to trace format
    trace = []
    if result.get('success'):
        module_logs = result.get('module_logs', [])
        for idx, log in enumerate(module_logs):
            structured = log.get('structured', {})
            trace_entry = {
                'module': structured.get('module', f'Module {idx}'),
                'title': f"{structured.get('module', f'Module {idx}')} Stage",
                'params': str(structured.get('inputs', {})),
                'details': str(structured.get('outputs', {}))
            }
            if idx == len(module_logs) - 1:
                trace_entry['decision'] = result.get('final_decision', 'do_nothing').title()
            trace.append(trace_entry)
    
    return jsonify({
        'success': True,
        'scenario_input': scenario,
        'trace': trace,
        'notification': notification,
        'timestamp': datetime.now(timezone.utc).isoformat()
    })


# =====================================================================
# SCENARIO STREAMING ENDPOINT: /api/scenarios/process-stream
# =====================================================================
@app.route('/api/scenarios/process-stream', methods=['GET'])
def process_custom_scenario_stream():
    """
    Stream custom scenario processing in real-time for UI terminal logs.
    This endpoint is designed for EventSource (GET + query params).
    """
    event_type = request.args.get('event_type', 'delay')
    severity = request.args.get('severity', 'medium')
    delay_hours = request.args.get('delay_hours', default=0.0, type=float)
    tier = request.args.get('tier', 'Silver')
    ltv_score = request.args.get('ltv_score', default=5000.0, type=float)
    tenure_months = request.args.get('tenure_months', default=6, type=int)
    communication_preference = request.args.get('communication_preference', 'message')
    phone_number = request.args.get('phone_number')
    custom_customer_name = request.args.get('customer_name')
    customer_email = request.args.get('customer_email')
    order_id = request.args.get('order_id')
    past_issues = request.args.get('past_issues', default=0, type=int)
    template_name = request.args.get('template_name', 'custom')

    customer_id = 999 + hash(template_name) % 100
    normalized_email = str(customer_email).strip().lower() if customer_email else None

    customer = Customer.query.filter_by(email=normalized_email).first() if normalized_email else None
    if not customer:
        customer = db.session.get(Customer, customer_id)

    if not customer:
        customer = Customer(
            id=customer_id,
            name=(custom_customer_name or f"Template Customer - {template_name}"),
            email=(normalized_email or f"template-{customer_id}@ghost.local"),
            tier=tier,
            ltv_score=float(ltv_score),
            communication_preference=communication_preference
        )
        db.session.add(customer)
        db.session.commit()
    else:
        # Update customer with latest form values
        if custom_customer_name and str(custom_customer_name).strip():
            customer.name = str(custom_customer_name).strip()
        if normalized_email and customer.email != normalized_email:
            owner = Customer.query.filter_by(email=normalized_email).first()
            if owner and owner.id != customer.id:
                customer = owner
            else:
                customer.email = normalized_email
        customer.tier = tier
        customer.ltv_score = float(ltv_score)
        customer.communication_preference = communication_preference
        db.session.commit()

    scenario = {
        'customer': {
            'id': customer_id,
            'tier': tier,
            'ltv_score': float(ltv_score),
            'tenure_months': int(tenure_months),
            'communication_preference': communication_preference
        },
        'event': {
            'event_type': event_type,
            'delay_hours': float(delay_hours),
            'severity': severity
        },
        'history': []
    }

    for i in range(max(0, int(past_issues))):
        scenario['history'].append({
            'timestamp': datetime.now(timezone.utc) - timedelta(days=30 - i * 5)
        })

    def stream_generator():
        # Clear any previous logs
        clear_log_queue()
        
        # Redirect stdout/stderr to capture logs
        original_stdout = sys.stdout
        original_stderr = sys.stderr
        log_buffer = []
        
        class LogCaptureBuffer:
            def write(self, message):
                if message and message.strip():
                    log_entry = {
                        'timestamp': datetime.now().strftime("%H:%M:%S"),
                        'message': message.strip(),
                        'type': 'log'
                    }
                    log_buffer.append(log_entry)
                return len(message)
            
            def flush(self):
                pass
        
        capture_buffer = LogCaptureBuffer()
        sys.stdout = capture_buffer
        sys.stderr = capture_buffer
        
        yield f"event: start\ndata: {json.dumps({'timestamp': datetime.now(timezone.utc).isoformat()})}\n\n"

        try:
            for event_type_name, event_data in predict_decision_stream(
                customer=scenario['customer'],
                event_data=scenario['event'],
                customer_history=scenario['history'],
                use_fallback=False
            ):
                # Yield any captured logs first
                while log_buffer:
                    try:
                        log_entry = log_buffer.pop(0)
                        yield f"event: log\ndata: {json.dumps(log_entry)}\n\n"
                    except IndexError:
                        break
                
                if event_type_name == 'module_complete':
                    structured = event_data.get('structured', {})
                    module_output = {
                        'module': structured.get('module'),
                        'status': structured.get('status'),
                        'inputs': structured.get('inputs', {}),
                        'outputs': structured.get('outputs', {}),
                        'terminal_line': event_data.get('terminal_line')
                    }
                    yield f"event: module_complete\ndata: {json.dumps(module_output)}\n\n"

                elif event_type_name == 'decision_complete':
                    notification = trigger_final_decision_notification(
                        customer=customer,
                        final_action=event_data.get('final_decision', 'do_nothing'),
                        communication_pref=communication_preference,
                        phone_number=phone_number,
                        order_details={
                            'template_name': template_name,
                            'order_id': order_id,
                            'customer_email': customer_email,
                            'flag': event_type
                        },
                        customer_name=custom_customer_name
                    )
                    notification_log = {
                        'timestamp': datetime.now().strftime('%H:%M:%S'),
                        'message': f"Notification ({communication_preference}): {notification.get('status', 'unknown')}",
                        'type': 'log'
                    }
                    yield f"event: log\ndata: {json.dumps(notification_log)}\n\n"
                    event_data['notification'] = notification
                    yield f"event: decision_complete\ndata: {json.dumps(event_data)}\n\n"

                elif event_type_name == 'error':
                    yield f"event: error\ndata: {json.dumps(event_data)}\n\n"
        finally:
            # Yield any remaining logs
            while log_buffer:
                try:
                    log_entry = log_buffer.pop(0)
                    yield f"event: log\ndata: {json.dumps(log_entry)}\n\n"
                except IndexError:
                    break
            
            # Restore stdout/stderr
            sys.stdout = original_stdout
            sys.stderr = original_stderr

    return Response(stream_with_context(stream_generator()), mimetype='text/event-stream', headers={
        'Cache-Control': 'no-cache',
        'X-Accel-Buffering': 'no'
    })


# =====================================================================
# ACTION EXECUTION ENDPOINT: /api/actions/execute
# =====================================================================
@app.route('/api/actions/execute', methods=['POST'])
def execute_action():
    """
    Execute the decided action for a customer.
    Sends message via Twilio if action requires customer contact.
    """
    data = request.get_json()
    
    # Validate required fields
    required = ['customer_id', 'action_type', 'communication_preference']
    if not all(field in data for field in required):
        return jsonify({'error': f'Missing required fields: {required}'}), 400
    
    customer_id = data.get('customer_id')
    action_type = data.get('action_type', 'do_nothing')
    communication_pref = data.get('communication_preference', 'message')
    notification_channel = data.get('notification_channel', 'whatsapp')
    
    # Get customer from database
    customer = db.session.get(Customer, customer_id)
    if not customer:
        return jsonify({'error': f'Customer {customer_id} not found'}), 404

    # event_id is required by Action model; auto-resolve latest customer event if omitted
    event_id = data.get('event_id')
    if not event_id:
        latest_event = Event.query.filter_by(customer_id=customer_id).order_by(Event.timestamp.desc()).first()
        if latest_event:
            event_id = latest_event.id
        else:
            return jsonify({
                'error': 'event_id is required (or customer must have at least one existing event)'
            }), 400
    
    # Determine phone number (use email field for now, in production use dedicated phone field)
    # Format: assume customer has international format phone or use email domain
    customer_phone = data.get('phone_number')
    if not customer_phone:
        # Mock phone number based on customer ID for demo/testing
        customer_phone = f'+1{customer_id:09d}'
    
    # Send message if action requires it
    notification_result = send_action_notification(
        customer_phone=customer_phone,
        customer_name=customer.name,
        action_type=action_type,
        communication_pref=communication_pref,
        order_details=data.get('order_details'),
        channel=notification_channel
    )
    
    # Log the action in database
    action_log = Action(
        event_id=event_id,
        rule_id=data.get('rule_id'),
        action_type=action_type,
        action_params={
            'communication_preference': communication_pref,
            'notification_channel': notification_channel,
            'notification_result': notification_result
        },
        executed_at=datetime.now(timezone.utc),
        status='completed' if notification_result.get('success') else 'failed'
    )
    db.session.add(action_log)
    db.session.commit()
    
    return jsonify({
        'success': notification_result.get('success', False),
        'action_type': action_type,
        'customer_id': customer_id,
        'event_id': event_id,
        'notification': notification_result,
        'action_id': action_log.id,
        'timestamp': datetime.now(timezone.utc).isoformat()
    })


# =====================================================================
# SERVER STARTUP
# =====================================================================
if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5001))
    app.run(host='0.0.0.0', port=port)
