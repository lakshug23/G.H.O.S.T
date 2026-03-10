"""
Bolna.ai Integration Service
Handles AI voice calls via Bolna.ai for customer communication.
"""

import os
import requests
import json
import sys
from datetime import datetime, timezone


# Bolna.ai Configuration
BOLNA_API_KEY = os.environ.get('BOLNA_API_KEY', 'mock_bolna_key_for_demo')
BOLNA_API_URL = os.environ.get('BOLNA_API_URL', 'https://api.bolna.ai/v1')
BOLNA_AGENT_ID = os.environ.get('BOLNA_AGENT_ID', 'default_agent')
BOLNA_ENABLED = os.environ.get('BOLNA_ENABLED', 'false').lower() == 'true'


def get_timestamp():
    """Get current timestamp in ISO format."""
    return datetime.now(timezone.utc).isoformat()


def log_call_event(event_type: str, customer_name: str, phone: str, action: str, status: str, call_id: str = None):
    """
    Log call events with acknowledgments.
    
    Args:
        event_type (str): 'INITIATED', 'CONNECTED', 'COMPLETED', 'FAILED', 'SKIPPED'
        customer_name (str): Customer name
        phone (str): Customer phone number
        action (str): Action type (credit, refund, email)
        status (str): Status message
        call_id (str): Bolna call ID (if applicable)
    """
    timestamp = datetime.now().strftime("%H:%M:%S")
    call_id_preview = f"{call_id[:12]}..." if call_id else "N/A"
    
    acknowledgments = {
        'INITIATED': f"[{timestamp}] Initiating AI call to {customer_name} ({phone}) for action: {action}",
        'CONNECTED': f"[{timestamp}] Call connected successfully with {customer_name}. Call ID: {call_id_preview}",
        'COMPLETED': f"[{timestamp}] Call completed with {customer_name}. Status: {status}",
        'FAILED': f"[{timestamp}] Call failed for {customer_name}. Reason: {status}",
        'SKIPPED': f"[{timestamp}] Call skipped for {customer_name}. Reason: {status}"
    }
    
    message = acknowledgments.get(event_type, f"[{timestamp}] {event_type}: {status}")
    print(message)
    sys.stdout.flush()
    
    return message


def create_call_agent(customer_name: str, customer_phone: str, action: str, amount: str = None) -> dict:
    """
    Initiate an AI voice call via Bolna.ai pre-configured agent.
    Passes customer context via metadata for personalization.
    
    Args:
        customer_name (str): Customer name
        customer_phone (str): Customer phone in E.164 format (+1234567890)
        action (str): Action type ('credit', 'refund', 'email')
        amount (str): Amount (₹ notation) for credit/refund actions
    
    Returns:
        dict: {
            'success': bool,
            'call_id': str (if successful),
            'status': str,
            'message': str,
            'timestamp': str
        }
    """
    try:
        # Normalize phone number
        phone = (customer_phone or '').strip()
        if not phone.startswith('+'):
            phone = f"+{phone}"
        
        # Log the initiation
        log_call_event('INITIATED', customer_name, phone, action, f"voice call")
        
        # For demo/testing, return mock response if API key is mock
        if BOLNA_API_KEY == 'mock_bolna_key_for_demo' or not BOLNA_ENABLED:
            mock_call_id = f"BOLNA_DEMO_{hash(customer_phone) % 10000:05d}"
            log_call_event('CONNECTED', customer_name, phone, action, "Demo mode - simulated")
            return {
                'success': True,
                'call_id': mock_call_id,
                'status': 'connected',
                'message': f'Call initiated with {customer_name} (Demo Mode)',
                'timestamp': get_timestamp(),
                'demo_mode': True,
                'api_response': {
                    'status': 'success',
                    'call_id': mock_call_id,
                    'message': f'AI agent connected with {customer_name}'
                }
            }
        
        # Build the Bolna API payload using pre-configured agent
        payload = {
            "agent_id": BOLNA_AGENT_ID,
            "recipient_phone_number": phone,
            "phone_number": phone,
            "metadata": {
                "customer_name": customer_name,
                "action_type": action,
                "amount": amount,
                "source": "GHOST_decision_engine"
            }
        }
        
        # Make actual API call to Bolna
        headers = {
            'Authorization': f'Bearer {BOLNA_API_KEY}',
            'Content-Type': 'application/json'
        }
        
        # Log the actual request for debugging
        endpoint = f"{BOLNA_API_URL}/call"
        print(f"[DEBUG] Bolna API Request:")
        print(f"  URL: {endpoint}")
        print(f"  Payload: {json.dumps(payload, indent=2)}")
        sys.stdout.flush()
        
        response = requests.post(
            endpoint,
            json=payload,
            headers=headers,
            timeout=10
        )
        
        if response.status_code in (200, 201):
            data = response.json()
            call_id = data.get('call_id') or data.get('id')
            log_call_event('CONNECTED', customer_name, phone, action, "Call initiated")
            return {
                'success': True,
                'call_id': call_id,
                'status': 'initiated',
                'message': f'Call initiated with {customer_name}',
                'timestamp': get_timestamp(),
                'api_response': data
            }
        else:
            error_msg = f"Bolna API error: {response.status_code} - {response.text}"
            log_call_event('FAILED', customer_name, phone, action, error_msg)
            return {
                'success': False,
                'status': 'failed',
                'error': error_msg,
                'timestamp': get_timestamp(),
                'api_response': {
                    'status': 'error',
                    'code': response.status_code,
                    'message': response.text
                }
            }
    
    except requests.exceptions.Timeout:
        error_msg = "Bolna API request timeout"
        log_call_event('FAILED', customer_name, customer_phone, action, error_msg)
        return {
            'success': False,
            'status': 'failed',
            'error': error_msg,
            'timestamp': get_timestamp()
        }
    except requests.exceptions.RequestException as e:
        error_msg = f"Bolna API connection error: {str(e)}"
        log_call_event('FAILED', customer_name, customer_phone, action, error_msg)
        return {
            'success': False,
            'status': 'failed',
            'error': error_msg,
            'timestamp': get_timestamp()
        }
    except Exception as e:
        error_msg = f"Unexpected error: {str(e)}"
        log_call_event('FAILED', customer_name, customer_phone, action, error_msg)
        return {
            'success': False,
            'status': 'failed',
            'error': error_msg,
            'timestamp': get_timestamp()
        }


def end_call(call_id: str) -> dict:
    """
    End an active Bolna call.
    
    Args:
        call_id (str): The Bolna call ID
    
    Returns:
        dict: Termination status
    """
    try:
        if not call_id or BOLNA_API_KEY == 'mock_bolna_key_for_demo':
            return {
                'success': True,
                'call_id': call_id,
                'status': 'ended',
                'timestamp': get_timestamp()
            }
        
        headers = {'Authorization': f'Bearer {BOLNA_API_KEY}'}
        response = requests.post(
            f"{BOLNA_API_URL}/call/{call_id}/end",
            headers=headers,
            timeout=5
        )
        
        if response.status_code in (200, 204):
            return {
                'success': True,
                'call_id': call_id,
                'status': 'ended',
                'timestamp': get_timestamp()
            }
        else:
            return {
                'success': False,
                'call_id': call_id,
                'error': f"Failed to end call: {response.status_code}",
                'timestamp': get_timestamp()
            }
    except Exception as e:
        return {
            'success': False,
            'call_id': call_id,
            'error': str(e),
            'timestamp': get_timestamp()
        }
