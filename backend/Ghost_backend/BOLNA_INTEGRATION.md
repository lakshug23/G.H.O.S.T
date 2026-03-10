# Bolna.ai Integration - AI Voice Calls for GHOST

## Overview

GHOST now supports **AI-powered voice calls** via Bolna.ai for customer communication. When the user selects **"Phone"** as the communication preference during scenario building or event processing, the system will initiate an AI voice call using your pre-configured Bolna agent to deliver the decision outcome (credit, refund, or support notice).

## Features

- **Pre-configured Agent**: Uses your existing Bolna agent ID for consistency
- **Outbound AI Calls**: Automatically places calls to customers with customer context via metadata
- **Smart Context**: Passes customer name, action type, and amount to your agent
- **Professional Experience**: Your agent handles natural conversation flow
- **Call Tracking**: Returns call IDs for monitoring and audit trails
- **Fallback & Demo Mode**: Works in demo mode without active API credentials

## Setup & Configuration

### 1. Prerequisites

- Bolna.ai account with a pre-configured voice agent
- Agent ID from your Bolna dashboard
- Bolna API key for authentication
- Customer phone numbers in E.164 format (e.g., `+919876543210`)

### 2. Environment Variables

Add the following to your `.env` file in the `backend/Ghost_backend/` directory:

```bash
# Bolna.ai API Configuration
BOLNA_API_KEY="your-bolna-api-key-here"        # Bearer token from Bolna dashboard
BOLNA_AGENT_ID="your-pre-configured-agent-id"  # Agent ID created in Bolna dashboard
BOLNA_API_URL="https://api.bolna.ai/v1"        # Bolna API endpoint (default shown)
BOLNA_ENABLED="false"                           # Set to true for production calls
```

**For Development/Demo**: Leave `BOLNA_ENABLED=false` and the system will generate mock call IDs without needing real API credentials.

**For Production**: 
1. Set `BOLNA_ENABLED=true`
2. Add your actual Bolna API key (from your Bolna dashboard)
3. Add your pre-configured agent ID (the agent you trained for customer communication)

### 3. Verify Installation

```bash
cd backend/Ghost_backend
python -c "from bolna_service import create_call_agent; print('✓ Bolna service loaded')"
```

## Usage

### Scenario Builder - Select Phone Communication

In the GHOST UI, when creating a scenario:

1. Navigate to **Scenario Builder**
2. Select scenario template or create custom
3. Under **Communication Preference**, click **Phone**
4. Fill in other parameters (event type, severity, customer tier, etc.)
5. Click **Process Scenario**
6. System will initiate AI voice call instead of sending messages

### Programmatic Usage

#### Example 1: Custom Scenario via API

```bash
curl -X POST http://localhost:5001/api/scenarios/process \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer your-auth-token" \
  -d '{
    "event_type": "delay",
    "severity": "high",
    "delay_hours": 24,
    "tier": "Gold",
    "ltv_score": 8200,
    "tenure_months": 12,
    "communication_preference": "phone",
    "phone_number": "+919876543210",
    "past_issues": 1
  }'
```

#### Example 2: Live Scenario with Phone

```bash
curl -X POST http://localhost:5001/api/simulate-scenario \
  -H "Content-Type: application/json" \
  -d '{
    "scenario_id": 1,
    "communication_preference": "phone",
    "phone_number": "+919876543210"
  }'
```

#### Example 3: Streaming Scenario with Phone

```bash
# EventSource streaming with phone communication
curl "http://localhost:5001/api/simulate-scenario-stream?scenario_id=1&communication_preference=phone&phone_number=%2B919876543210"
```

## API Technical Details

### Bolna.ai Endpoint

```
POST https://api.bolna.ai/v1/calls
Authorization: Bearer {BOLNA_API_KEY}
Content-Type: application/json
```

### Request Payload

GHOST automatically sends:

```json
{
  "agent_id": "your-pre-configured-agent-id",
  "phone_number": "+919876543210",
  "metadata": {
    "customer_name": "John Doe",
    "action_type": "credit",
    "amount": "₹800",
    "source": "GHOST_decision_engine"
  }
}
```

**How It Works**:
1. Your Bolna agent is pre-configured in Bolna's dashboard
2. GHOST passes the agent_id (from `BOLNA_AGENT_ID` env var)
3. Customer context is provided via metadata for personalization
4. Bolna routes the call to your pre-trained agent
5. Agent handles conversation using the provided context

### Success Response Example

```json
{
  "success": true,
  "call_id": "call_abc123xyz789",
  "status": "initiated",
  "message": "Call initiated to +919876543210",
  "timestamp": "2026-03-01T10:30:45.123456Z"
}
```

## Response Format

When phone communication is selected, GHOST returns:

```json
{
  "success": true,
  "call_id": "BOLNA_DEMO_12345",
  "status": "connected",
  "message": "Call connected to John Doe",
  "timestamp": "2026-03-01T10:30:45.123456+00:00",
  "api_response": {
    "status": "success",
    "call_id": "BOLNA_DEMO_12345",
    "message": "AI agent connected with John Doe"
  }
}
```

**Key Fields**:
- `call_id`: Unique identifier for tracking the call
- `status`: `initiated`, `connected`, `completed`, `failed`, `skipped`
- `timestamp`: When the call was initiated

## Voice Script Examples

### Credit Action (₹800)

AI Agent: *"Hello John, we're calling from customer support. Due to a recent delay in your order, we'd like to offer you ₹800 as a gesture of goodwill. Would you like us to proceed with crediting this amount to your account?"*

### Refund Action

AI Agent: *"Hello John, we're calling from customer support. For the inconvenience caused, we'd like to issue a full refund to your original payment method. Can we proceed with this refund?"*

### General Support

AI Agent: *"Hello John, we're calling from customer support to follow up on your recent order and address any concerns you may have. How can we assist you today?"*

## Terminal Logging

Voice call events are logged to the backend terminal with timestamps:

```
[10:30:45] Initiating AI call to John Doe (+919876543210) for action: credit
[10:30:46] Call connected successfully with John Doe. Call ID: BOLNA_DEMO_12345
[10:31:15] Call completed with John Doe. Status: Success
```

## Communication Preference Routing

The system automatically routes communication based on selected preference:

| Preference | Channel | Handler | Use Case |
|-----------|---------|---------|----------|
| **message** | SMS/WhatsApp | Twilio | Quick notifications |
| **email** | Email | SMTP/Twilio | Formal communications |
| **phone** | Voice Call | Bolna.ai | Personal, complex issues |

## Demo Mode

**Without Bolna API Key**, the system operates in demo mode:

```python
# Demo response (no actual call placed)
{
  "success": true,
  "call_id": "BOLNA_DEMO_12345",
  "status": "connected",
  "message": "Call connected to John Doe (Demo Mode)",
  "demo_mode": true
}
```

This allows you to:
- Test the UI and workflows
- Verify call routing works
- See simulated responses in terminal
- Test without active billing

## Error Handling

If Bolna.ai call fails:

```python
{
  "success": false,
  "status": "failed",
  "error": "Bolna API error: 401 - Unauthorized",
  "timestamp": "2026-03-01T10:30:45.123456+00:00"
}
```

**Common Issues**:
- `401 Unauthorized`: Check `BOLNA_API_KEY` is correct
- `Timeout`: Network connectivity or Bolna API down
- `Invalid phone number`: Ensure E.164 format (+country_code_number)

## Architecture

### File Structure

```
backend/Ghost_backend/
├── bolna_service.py           # Bolna.ai integration
├── twilio_service.py          # SMS/WhatsApp messaging
├── app.py                     # Routing logic
├── BOLNA_INTEGRATION.md       # This file
```

### Call Flow

```
User selects "Phone" preference
        ↓
Process Scenario / Simulate Scenario
        ↓
trigger_final_decision_notification()
        ↓
communication_pref == 'phone'? → YES
        ↓
create_call_agent(customer_name, phone, action, amount)
        ↓
Bolna.ai API: POST /calls with pre-configured agent_id
        ↓
Request payload includes metadata with customer context
        ↓
Return call_id + status
        ↓
Format response for frontend
        ↓
Terminal logs call event (INITIATED → CONNECTED → COMPLETED)
```

## Best Practices

1. **Test with Demo Mode First**: Verify flows work before enabling actual API
2. **Use E.164 Phone Format**: Always use interna tional format (+country_code_number)
3. **Monitor Call Costs**: Bolna.ai charges per-minute; implement call duration limits
4. **Audit Calls**: Store call_id for audit trail (logged automatically)
5. **Error Logging**: Check backend terminal for call failures and reasons

## Frontend Integration

In the Scenario Builder UI, when "Phone" is selected:

```typescript
// App.tsx - Communication preference state
const [scenarioCommunicationPrefs, setScenarioCommunicationPrefs] = useState({
  1: 'phone',  // Standard Incident → use phone
  2: 'phone',  // Systemic Crisis → use phone
  3: 'phone'   // Fraud Suspicion → use phone
});

// When processing scenario
const response = await fetch('/api/scenarios/process', {
  method: 'POST',
  body: JSON.stringify({
    communication_preference: 'phone',
    phone_number: '+919876543210'
  })
});
```

The response will show:
- Call connected successfully
- Call ID for tracking
- Timestamp of initiation

## Monitoring & Analytics

To track voice calls:

1. **Check Terminal Output**: Real-time call logs with timestamps
2. **Response Status**: `call_id` indicates successful initiation
3. **Database Audits**: Call metadata stored in Action table
4. **Bolna Dashboard**: Monitor call duration, cost, success rates at bolna.ai console

## Future Enhancements

- [ ] Call recording & compliance features
- [ ] Real-time call status updates (WebSocket)
- [ ] IVR options for customer preferences
- [ ] Multi-language voice selection
- [ ] Call callback functionality
- [ ] Analytics dashboard in GHOST UI

## Support

For Bolna.ai specific issues:
- Documentation: https://docs.bolna.ai
- Support: support@bolna.ai

For GHOST integration issues:
- Check `BOLNA_API_KEY` environment variable
- Verify phone number format (+country_code_number)
- Check terminal logs for detailed error messages
