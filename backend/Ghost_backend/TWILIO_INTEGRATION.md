# Twilio Integration Guide

## Overview

The GHOST system now integrates with **Twilio** to send SMS messages to customers when `communication_preference` is set to `'message'` and an action requires customer notification.

## Setup Instructions

### 1. Get Twilio Credentials

1. Go to [Twilio Console](https://console.twilio.com)
2. Sign up for a free account (includes $15 trial credit)
3. Note your:
   - **Account SID**: Found on dashboard (AC_xxxxxxx...)
   - **Auth Token**: Found on dashboard
   - **Phone Number**: Twilio-provided number (format: +1XXXXXXXXXX)

### 2. Configure Environment Variables

Create or update `.env` in the backend directory:

```bash
TWILIO_ACCOUNT_SID=AC_your_account_sid_here
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+1234567890
TWILIO_ENABLED=true
```

Or copy from `.env.example`:
```bash
cp .env.example .env
# Edit .env with your Twilio credentials
```

### 3. Install Twilio Package

```bash
pip install twilio==8.10.0
```

Or update via requirements.txt:
```bash
pip install -r requirements.txt
```

---

## How It Works

### Decision Flow with Messaging

```
1. Scenario Submitted
   ↓
2. 5-Module Pipeline Executes
   ├─ Module 1: Event Ingestion
   ├─ Module 2: Friction Scoring
   ├─ Module 3: Customer Context
   ├─ Module 4: Rules Engine
   └─ Module 5: Decision Engine (ML)
   ↓
3. Final Action Determined (credit, refund, email, do_nothing)
   ↓
4. If communication_preference = 'message':
   └─ POST /api/actions/execute
      ├─ Trigger Twilio SMS send
      └─ Log action in database
```

### Message Templates

Messages are auto-generated based on action type:

| Action | Message |
|--------|---------|
| **credit** | "Hi {name}, we've applied a $10 credit to your account..." |
| **refund** | "Hi {name}, we're processing a full refund..." |
| **email** | "Hi {name}, thank you for reaching out. A specialist will respond..." |
| **do_nothing** | (No message sent) |

---

## API Endpoint

### Execute Action & Send Message

**POST** `/api/actions/execute`

**Request Body:**
```json
{
  "customer_id": 1,
  "action_type": "credit",
  "communication_preference": "message",
  "phone_number": "+19876543210",
  "order_details": {
    "order_id": "ORD-12345",
    "amount": 45.99
  }
}
```

**Response (Success):**
```json
{
  "success": true,
  "action_type": "credit",
  "customer_id": 1,
  "notification": {
    "success": true,
    "message_sid": "SM_xxxxxxxxxxxxxxxx",
    "status": "sent",
    "timestamp": "2026-03-01T10:30:45Z",
    "phone": "+19876543210"
  },
  "action_id": 42,
  "timestamp": "2026-03-01T10:30:45Z"
}
```

**Response (Mock Mode - No Credentials):**
```json
{
  "success": true,
  "action_type": "credit",
  "customer_id": 1,
  "notification": {
    "success": true,
    "message_sid": "SM_MOCK_1704110445.123",
    "status": "queued_mock",
    "timestamp": "2026-03-01T10:30:45Z",
    "message": "Mock Twilio (not configured)",
    "phone": "+19876543210"
  },
  "action_id": 42,
  "timestamp": "2026-03-01T10:30:45Z"
}
```

---

## Testing

### Test in Mock Mode (No Twilio Account)

If you don't have Twilio credentials, the system runs in **mock mode**:
- Messages are logged but not actually sent
- Response includes `"status": "queued_mock"`
- Perfect for development/testing

### Test with Real Twilio

1. Set `TWILIO_ENABLED=true` in `.env`
2. Add real credentials
3. Send POST request to `/api/actions/execute`
4. Check Twilio Console logs to verify delivery

### Example cURL Command

```bash
curl -X POST http://localhost:5001/api/actions/execute \
  -H "Content-Type: application/json" \
  -d '{
    "customer_id": 1,
    "action_type": "credit",
    "communication_preference": "message",
    "phone_number": "+19876543210"
  }'
```

---

## Mock vs Real Mode

| Feature | Mock Mode | Real Mode |
|---------|-----------|-----------|
| Requires Twilio Account | ❌ No | ✅ Yes |
| Actually sends SMS | ❌ No | ✅ Yes |
| Logs delivery | ✅ Yes | ✅ Yes |
| Cost | 🆓 Free | 💰 $0.0075/SMS |
| Use case | Development | Production |

---

## Troubleshooting

### "Twilio not configured"

**Solution**: Check your `.env` file has valid credentials:
```bash
echo $TWILIO_ACCOUNT_SID
echo $TWILIO_AUTH_TOKEN
echo $TWILIO_PHONE_NUMBER
```

### "Invalid phone number format"

**Solution**: Phone numbers must be in E.164 format:
- ✅ Correct: `+19876543210`
- ❌ Wrong: `9876543210`, `(987) 654-3210`

### "Authentication failed"

**Solution**: Verify credentials are correct in Twilio Console:
1. Login to [https://console.twilio.com](https://console.twilio.com)
2. Copy Account SID and Auth Token exactly
3. No extra spaces or quotes in `.env`

---

## Integration with Scenario Builder

When using the **Scenario Builder**:

1. Select "Custom Scenario Builder" template
2. Form auto-selects `communication_preference = "message"`
3. Submit scenario
4. Backend executes decision pipeline
5. **If action = credit/refund/email**, automatically sends SMS to customer
6. Result logged in decision audit trail

---

## Database Schema

Actions are logged in the `Action` table:

```python
action_log = Action(
    event_id=event_id,
    rule_id=rule_id,
    action_type='credit',                          # What action was taken
    action_params={                              # How it was executed
        'communication_preference': 'message',
        'notification_result': {...}             # Twilio response
    },
    executed_at=datetime.now(timezone.utc),
    status='completed'                           # or 'failed'
)
```

Query recent actions:
```python
from models import Action
actions = Action.query.order_by(Action.executed_at.desc()).limit(10).all()
```

---

## Production Checklist

- [ ] Set `TWILIO_ENABLED=true` in production `.env`
- [ ] Use real Twilio Account SID and Auth Token
- [ ] Update `TWILIO_PHONE_NUMBER` to your registered business number
- [ ] Add real phone numbers to customer database (not mocked)
- [ ] Test with small batch before full deployment
- [ ] Monitor Twilio Console for delivery reports
- [ ] Set up Twilio webhooks for delivery status updates (optional)

---

## Costs & Billing

- **Twilio Free Trial**: $15 USD credit (messages included)
- **Per Message Cost**: ~$0.0075 USD (varies by region)
- **Monitor usage**: https://console.twilio.com/billing

---

## Support

For issues with Twilio:
- [Twilio Docs](https://www.twilio.com/docs)
- [Twilio Python SDK](https://www.twilio.com/docs/libraries/python)
- [Support](https://support.twilio.com)
