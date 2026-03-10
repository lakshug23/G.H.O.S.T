import os
import requests
from datetime import datetime, timezone


APPS_SCRIPT_URL = os.environ.get(
    'APPS_SCRIPT_URL',
    'https://script.google.com/a/macros/psgitech.ac.in/s/AKfycbw5WezagigthGM4poiqBS8OcttZc22LI39KsiUZ1qLBBvjJh0akV-68VYsEBWSgb9v_/exec'
)


def _ts() -> str:
    return datetime.now(timezone.utc).isoformat()


def send_email_notification(customer_email: str, customer_name: str, order_id: str, flag: str) -> dict:
    email = (customer_email or '').strip()
    if not email:
        return {
            'success': False,
            'status': 'failed',
            'error': 'Customer email is required for email communication',
            'timestamp': _ts()
        }

    payload = {
        'email': email,
        'name': (customer_name or 'Customer').strip() or 'Customer',
        'order_id': (order_id or 'ORD-0001').strip() or 'ORD-0001',
        'issue': (flag or 'manual').strip().lower() or 'manual',
        'flag': (flag or 'manual').strip().lower() or 'manual'
    }

    print(f"[EMAIL] Sending Apps Script email to {payload['email']} for order {payload['order_id']} (issue={payload['issue']})")

    try:
        response = requests.post(
            APPS_SCRIPT_URL,
            json=payload,
            headers={'Content-Type': 'application/json'},
            timeout=12
        )
        response.raise_for_status()

        try:
            data = response.json()
        except ValueError:
            data = {'raw_response': response.text}

        raw_text = (response.text or '').lower()
        raw_json_blob = str(data).lower()
        has_error_marker = (
            'exception' in raw_text
            or 'error' in raw_text
            or 'exception' in raw_json_blob
            or 'error' in raw_json_blob
            or '<!doctype html>' in raw_text
        )

        if has_error_marker:
            print(f"[EMAIL] Apps Script reported error payload: {data}")
            return {
                'success': False,
                'status': 'failed',
                'channel': 'email',
                'customer_name': payload['name'],
                'customer_email': payload['email'],
                'order_id': payload['order_id'],
                'issue': payload['issue'],
                'flag': payload['flag'],
                'error': 'Apps Script returned an error response',
                'api_response': data,
                'timestamp': _ts()
            }

        print(f"[EMAIL] Apps Script response: {data}")

        return {
            'success': True,
            'status': 'sent',
            'channel': 'email',
            'customer_name': payload['name'],
            'customer_email': payload['email'],
            'order_id': payload['order_id'],
            'issue': payload['issue'],
            'flag': payload['flag'],
            'api_response': data,
            'timestamp': _ts()
        }
    except requests.exceptions.RequestException as exc:
        print(f"[EMAIL] Apps Script error: {exc}")
        return {
            'success': False,
            'status': 'failed',
            'error': f'Apps Script email error: {exc}',
            'timestamp': _ts()
        }
