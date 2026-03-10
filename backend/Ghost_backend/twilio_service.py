"""
Twilio Integration Service
Handles sending SMS/WhatsApp messages via Twilio for customer communication.
"""

import os
import sys
from twilio.rest import Client
from datetime import datetime, timezone

# Twilio Configuration
TWILIO_ACCOUNT_SID = os.environ.get('TWILIO_ACCOUNT_SID', 'AC_MOCK_SID_FOR_DEMO')
TWILIO_AUTH_TOKEN = os.environ.get('TWILIO_AUTH_TOKEN', 'mock_token_for_demo')
TWILIO_PHONE_NUMBER = os.environ.get('TWILIO_PHONE_NUMBER', '+1234567890')
TWILIO_WHATSAPP_FROM = os.environ.get('TWILIO_WHATSAPP_FROM', 'whatsapp:+14155238886')
TWILIO_CHANNEL = os.environ.get('TWILIO_CHANNEL', 'whatsapp').strip().lower()
TWILIO_ENABLED = os.environ.get('TWILIO_ENABLED', 'false').lower() == 'true'

# Initialize Twilio Client
try:
    twilio_client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
    TWILIO_CONFIGURED = True
except Exception as e:
    print(f"WARNING: Twilio not configured: {str(e)}")
    twilio_client = None
    TWILIO_CONFIGURED = False


def get_timestamp():
    """Get current timestamp in ISO format."""
    return datetime.now(timezone.utc).isoformat()


def log_message_event(event_type: str, customer_name: str, phone: str, action: str, status: str, message_sid: str = None):
    """
    Log message sending events with acknowledgments.
    
    Args:
        event_type (str): 'INITIATED', 'SENT', 'FAILED', 'SKIPPED'
        customer_name (str): Customer name
        phone (str): Customer phone number
        action (str): Action type (credit, refund, email)
        status (str): Status message
        message_sid (str): Twilio message SID (if applicable)
    """
    timestamp = datetime.now().strftime("%H:%M:%S")
    sid_preview = f"{message_sid[:12]}..." if message_sid else "N/A"
    
    acknowledgments = {
        'INITIATED': f"[{timestamp}] Initiating message sending to {customer_name} ({phone}) for action: {action}",
        'SENT': f"[{timestamp}] Message successfully sent to {customer_name}. SID: {sid_preview} Status: {status}",
        'FAILED': f"[{timestamp}] Failed to send message to {customer_name}. Reason: {status}",
        'SKIPPED': f"[{timestamp}] Message skipped for {customer_name}. Reason: {status}"
    }
    
    message = acknowledgments.get(event_type, f"[{timestamp}] {event_type}: {status}")
    print(message)
    sys.stdout.flush()
    
    return message


def _normalize_recipient(channel: str, customer_phone: str) -> str:
    phone = (customer_phone or '').strip()
    if channel == 'whatsapp':
        if phone.startswith('whatsapp:'):
            return phone
        return f"whatsapp:{phone}"
    return phone


def _get_sender(channel: str) -> str:
    if channel == 'whatsapp':
        return TWILIO_WHATSAPP_FROM
    return TWILIO_PHONE_NUMBER


def send_twilio_message(customer_phone: str, message_body: str, channel: str = 'whatsapp') -> dict:
    """
    Send SMS/WhatsApp message via Twilio.
    
    Args:
        customer_phone (str): Customer's phone number (E.164 format: +1234567890)
        message_body (str): Message content to send
        channel (str): 'whatsapp' or 'sms'
    
    Returns:
        dict: {
            'success': bool,
            'message_sid': str (if successful),
            'status': str,
            'timestamp': str,
            'error': str (if failed)
        }
    """
    try:
        selected_channel = (channel or TWILIO_CHANNEL).strip().lower()
        if selected_channel not in ('whatsapp', 'sms'):
            selected_channel = TWILIO_CHANNEL if TWILIO_CHANNEL in ('whatsapp', 'sms') else 'whatsapp'

        recipient = _normalize_recipient(selected_channel, customer_phone)
        sender = _get_sender(selected_channel)

        if not TWILIO_ENABLED or not TWILIO_CONFIGURED or twilio_client is None:
            # Disabled/mock mode - do not send externally
            disabled_reason = 'TWILIO_ENABLED is false' if not TWILIO_ENABLED else 'Twilio client not configured'
            return {
                'success': False,
                'message_sid': f'SM_MOCK_{datetime.now(timezone.utc).timestamp()}',
                'status': 'skipped',
                'timestamp': datetime.now(timezone.utc).isoformat(),
                'message': 'Twilio send skipped',
                'reason': disabled_reason,
                'phone': recipient,
                'body': message_body,
                'channel': selected_channel,
                'from': sender
            }
        
        # Send real message via Twilio
        message = twilio_client.messages.create(
            body=message_body,
            from_=sender,
            to=recipient
        )
        
        return {
            'success': True,
            'message_sid': message.sid,
            'status': message.status,
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'phone': recipient,
            'channel': selected_channel,
            'from': sender
        }
    
    except Exception as e:
        return {
            'success': False,
            'status': 'failed',
            'timestamp': datetime.now(timezone.utc).isoformat(),
            'error': str(e),
            'phone': customer_phone,
            'channel': channel
        }


def generate_action_message(action_type: str, customer_name: str, order_details: dict = None) -> str:
    """
    Generate customer-friendly message based on action type.
    
    Args:
        action_type (str): Type of action (credit, refund, email, do_nothing)
        customer_name (str): Customer's name
        order_details (dict): Optional order context
    
    Returns:
        str: Message body to send
    """
    if action_type == 'refund':
        return f"Hi {customer_name}, we're processing a full refund for your order. You'll see it in 2-3 business days. Thank you for your patience! - G.H.O.S.T Customer Support"
    
    elif action_type == 'credit':
        return f"Hi {customer_name}, we've applied ₹800 credit to your account as an apology for the inconvenience. Use it on your next order! - G.H.O.S.T Customer Support"
    
    elif action_type == 'email':
        return f"Hi {customer_name}, thank you for reaching out. A specialist will respond to your message shortly. - G.H.O.S.T Customer Support"
    
    else:
        return f"Hi {customer_name}, thank you for being a valued customer. - G.H.O.S.T Customer Support"


def send_action_notification(
    customer_phone: str,
    customer_name: str,
    action_type: str,
    communication_pref: str = 'message',
    order_details: dict = None,
    channel: str = 'whatsapp'
) -> dict:
    """
    Send action notification to customer via appropriate channel.
    
    Args:
        customer_phone (str): Customer's phone number
        customer_name (str): Customer's name
        action_type (str): Type of action taken (credit, refund, email, do_nothing)
        communication_pref (str): Communication preference (message, email, etc.)
        order_details (dict): Optional order context
    
    Returns:
        dict: Notification delivery result with acknowledgment
    """
    
    # Skip if communication preference is not 'message', or if using 'phone' (handled by Bolna), or action is 'do_nothing'
    if communication_pref == 'phone':
        ack_message = log_message_event(
            'SKIPPED', 
            customer_name, 
            customer_phone, 
            action_type,
            f'Routing to Bolna.ai voice call (phone preference)'
        )
        return {
            'success': False,
            'reason': f'Phone calls routed to Bolna.ai (use Bolna service)',
            'status': 'skipped',
            'acknowledgment': ack_message,
            'timestamp': get_timestamp()
        }
    
    if communication_pref == 'email':
        # Email delivery - log and skip for now (can be enhanced with SMTP)
        ack_message = log_message_event(
            'SKIPPED', 
            customer_name, 
            customer_phone, 
            action_type,
            f'Email delivery (pref: {communication_pref}) - SMTP not yet configured'
        )
        return {
            'success': False,
            'reason': f'Email delivery not yet configured',
            'status': 'skipped',
            'acknowledgment': ack_message,
            'timestamp': get_timestamp()
        }
    
    if communication_pref != 'message' or action_type == 'do_nothing':
        ack_message = log_message_event(
            'SKIPPED', 
            customer_name, 
            customer_phone, 
            action_type,
            f'Communication preference is {communication_pref}'
        )
        return {
            'success': False,
            'reason': f'Notification skipped (pref: {communication_pref}, action: {action_type})',
            'status': 'skipped',
            'acknowledgment': ack_message,
            'timestamp': get_timestamp()
        }
    
    # Log: Message sending initiated
    ack_init = log_message_event('INITIATED', customer_name, customer_phone, action_type, 'pending')
    
    # Generate message
    message_body = generate_action_message(action_type, customer_name, order_details)
    
    # Send via Twilio
    result = send_twilio_message(customer_phone, message_body, channel=channel)
    
    # Log: Message result acknowledgment
    ack_result = None
    if result.get('success'):
        ack_result = log_message_event(
            'SENT',
            customer_name,
            customer_phone,
            action_type,
            result.get('status', 'queued'),
            result.get('message_sid')
        )
    else:
        ack_result = log_message_event(
            'FAILED',
            customer_name,
            customer_phone,
            action_type,
            result.get('error', 'Unknown error')
        )
    
    return {
        **result,
        'action_type': action_type,
        'customer_name': customer_name,
        'channel': (channel or TWILIO_CHANNEL).strip().lower(),
        'acknowledgment': ack_result,
        'timestamp': get_timestamp()
    }
