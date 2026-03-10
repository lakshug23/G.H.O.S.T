# GHOST SSE Endpoint API Documentation

## Overview

The `/api/simulate-scenario-stream` endpoint provides real-time, Server-Sent Events (SSE) streaming of the decision engine pipeline execution. This allows clients to see the decision-making process unfold in real-time, with each module's logs streamed as they complete.

---

## Endpoint Details

### URL
```
/api/simulate-scenario-stream
```

### Methods
- **GET**: For EventSource (browser native)
- **POST**: For fetch/XMLHttpRequest with custom streaming

### Authentication
**Status**: NOT REQUIRED (auth exempt)  
This endpoint is added to the `SSE_EXEMPT_ROUTES` in `auth.py`, so it can be accessed without Bearer token authentication. This is intentional for demo/testing purposes.

### Response Headers
```
Content-Type: text/event-stream
Cache-Control: no-cache
X-Accel-Buffering: no
Connection: keep-alive
```

---

## Request

### GET Request

```bash
curl "http://localhost:5001/api/simulate-scenario-stream?scenario_id=1"
```

### POST Request

```bash
curl -X POST "http://localhost:5001/api/simulate-scenario-stream" \
  -H "Content-Type: application/json" \
  -d '{"scenario_id": 1}'
```

### Query Parameters / Body

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `scenario_id` | integer | 1 | Test scenario ID (1, 2, or 3) |

---

## Test Scenarios

### Scenario 1: High Churn Risk - Premium Customer
- **Trigger**: 48-hour delay
- **Customer**: Platinum tier, $2,500 LTV, 24-month tenure
- **History**: 2 past issues
- **Expected Decision**: Refund (rule-based high confidence)

### Scenario 2: Medium Risk - Engagement Drop
- **Trigger**: Engagement drop signal
- **Customer**: Gold tier, $800 LTV, 18-month tenure
- **History**: 1 past event
- **Expected Decision**: Email or credit (depends on ML/rules)

### Scenario 3: Low Risk - Loyal Customer
- **Trigger**: Minor complaint
- **Customer**: Silver tier, $200 LTV, 48-month tenure
- **History**: Clean (no past issues)
- **Expected Decision**: None or email (low risk)

---

## Response Format

The endpoint streams **Server-Sent Events** (SSE) in the following format:

```
data: <JSON>\n\n
```

Each event is a complete JSON object with a `type` field indicating the message category.

---

## Event Types

### 1. `scenario_start`
Emitted at the beginning of the stream.

```json
{
  "type": "scenario_start",
  "scenario_id": 1,
  "scenario_name": "High Churn Risk - Premium Customer",
  "timestamp": "2026-03-01T12:34:56.789123"
}
```

### 2. `ml_status`
Indicates whether the system is using real ML models or fallback rules.

```json
{
  "type": "ml_status",
  "status": "🔴 REAL ML MODE",
  "models_loaded": true,
  "timestamp": "2026-03-01T12:34:56.789123"
}
```

**Status Messages**:
- `🔴 REAL ML MODE`: XGBoost models loaded, using real ML predictions
- `⚠️ FALLBACK MODE (Rules Only)`: ML models unavailable, using decision rules

### 3. `module_log`
Emitted for each of the 5 decision pipeline modules.

```json
{
  "type": "module_log",
  "module_index": 1,
  "module_name": "Event Ingestion",
  "status": "success",
  "inputs": {
    "event_type": "delay",
    "delay_hours": 48.0,
    "severity": "high",
    "has_history": true
  },
  "outputs": {
    "event_type": "delay",
    "delay_hours_normalized": 48.0,
    "severity_score": 3,
    "past_event_count": 2,
    "validation_passed": true,
    "validation_errors": []
  },
  "terminal_line": "✓ [Event Ingestion] SUCCESS",
  "timestamp": "2026-03-01T12:34:56.789123"
}
```

**Module Sequence**:
1. Event Ingestion (validate/normalize)
2. Friction Scoring (compute risk 0-1)
3. Customer Context (load profile)
4. Rules Engine (deterministic rules)
5. Decision Engine (ML prediction + conflict resolution)

### 4. `final_decision`
Emitted after all modules complete.

```json
{
  "type": "final_decision",
  "final_action": "refund",
  "decision_path": "RULE_CONFIRMED",
  "churn_probability": 0.752,
  "customer_id": 1001,
  "total_modules": 5,
  "timestamp": "2026-03-01T12:34:56.789123"
}
```

**Fields**:
- `final_action`: Recommended action (none, email, credit, refund)
- `decision_path`: How decision was made
  - `RULE_CONFIRMED`: Rules and ML agree (or ML unavailable)
  - `RULE_OVERRIDDEN`: ML disagreed with higher confidence
  - `ML_FALLBACK`: ML unavailable, used rules
- `churn_probability`: Estimated churn risk (0-1), null if unavailable
- `customer_id`: Customer ID from test scenario
- `total_modules`: Number of modules executed (should be 5)

### 5. `stream_complete`
Emitted when the stream ends successfully.

```json
{
  "type": "stream_complete",
  "timestamp": "2026-03-01T12:34:56.789123"
}
```

### 6. `error`
Emitted if an error occurs during pipeline execution.

```json
{
  "type": "error",
  "error": "Pipeline execution failed: <details>",
  "timestamp": "2026-03-01T12:34:56.789123"
}
```

---

## JavaScript Client Example

### Using EventSource (Recommended)

```javascript
function streamDecisionPipeline(scenarioId = 1) {
  const eventSource = new EventSource(
    `/api/simulate-scenario-stream?scenario_id=${scenarioId}`
  );
  
  eventSource.onmessage = function(event) {
    const data = JSON.parse(event.data);
    
    switch(data.type) {
      case 'scenario_start':
        console.log(`Starting: ${data.scenario_name}`);
        break;
      
      case 'ml_status':
        console.log(`ML Status: ${data.status}`);
        break;
      
      case 'module_log':
        console.log(`[Module ${data.module_index}] ${data.module_name}`);
        console.log(`Status: ${data.status}`);
        console.log(`Outputs:`, data.outputs);
        break;
      
      case 'final_decision':
        console.log(`Decision: ${data.final_action}`);
        console.log(`Path: ${data.decision_path}`);
        console.log(`Churn Risk: ${data.churn_probability}`);
        break;
      
      case 'stream_complete':
        console.log('Pipeline complete!');
        eventSource.close();
        break;
      
      case 'error':
        console.error(`Error: ${data.error}`);
        eventSource.close();
        break;
    }
  };
  
  eventSource.onerror = function(error) {
    console.error('Connection error:', error);
    eventSource.close();
  };
}

// Start streaming
streamDecisionPipeline(1);
```

### Using Fetch with ReadableStream

```javascript
async function streamDecisionFetch(scenarioId = 1) {
  const response = await fetch('/api/simulate-scenario-stream', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario_id: scenarioId })
  });
  
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    
    for (let i = 0; i < lines.length - 1; i++) {
      if (lines[i].startsWith('data: ')) {
        const message = lines[i].substring(6);
        if (message) {
          const data = JSON.parse(message);
          // Process data...
          console.log(data);
        }
      }
    }
    
    buffer = lines[lines.length - 1];
  }
}

// Start streaming
streamDecisionFetch(1);
```

---

## React Integration Example

```jsx
import { useEffect, useState } from 'react';

function DecisionStreamComponent() {
  const [logs, setLogs] = useState([]);
  const [decision, setDecision] = useState(null);
  
  useEffect(() => {
    let eventSource = null;
    
    const startStream = (scenarioId) => {
      eventSource = new EventSource(
        `/api/simulate-scenario-stream?scenario_id=${scenarioId}`
      );
      
      eventSource.onmessage = (event) => {
        const data = JSON.parse(event.data);
        
        if (data.type === 'module_log') {
          setLogs(prev => [...prev, {
            module: data.module_name,
            status: data.status,
            outputs: data.outputs
          }]);
        } else if (data.type === 'final_decision') {
          setDecision({
            action: data.final_action,
            path: data.decision_path,
            churnRisk: data.churn_probability
          });
        } else if (data.type === 'stream_complete') {
          eventSource.close();
        }
      };
    };
    
    startStream(1);
    
    return () => {
      if (eventSource) eventSource.close();
    };
  }, []);
  
  return (
    <div>
      <h2>Decision Pipeline Stream</h2>
      <div>
        {logs.map((log, idx) => (
          <div key={idx}>
            <strong>{log.module}</strong> - {log.status}
          </div>
        ))}
      </div>
      {decision && (
        <div>
          <h3>Final Decision: {decision.action}</h3>
          <p>Path: {decision.path}</p>
          <p>Churn Risk: {decision.churnRisk}</p>
        </div>
      )}
    </div>
  );
}
```

---

## Testing the Endpoint

### Option 1: Browser-Based Test Client

A visual test client is provided at:
```
/Ghost_backend/sse_test_client.html
```

Open this file in a browser and use the scenario buttons to test the endpoint.

### Option 2: Command Line (curl)

```bash
# Scenario 1
curl -N "http://localhost:5001/api/simulate-scenario-stream?scenario_id=1"

# Scenario 2
curl -X POST "http://localhost:5001/api/simulate-scenario-stream" \
  -H "Content-Type: application/json" \
  -d '{"scenario_id": 2}' \
  -N
```

The `-N` flag disables buffering to see real-time output.

### Option 3: Python

```python
import requests
import json

response = requests.post(
    'http://localhost:5001/api/simulate-scenario-stream',
    json={'scenario_id': 1},
    stream=True
)

for line in response.iter_lines():
    if line.startswith(b'data: '):
        data = json.loads(line[6:])
        print(f"{data['type']}: {data}")
```

---

## Performance Characteristics

- **Latency**: Modules stream as they complete (typically < 100ms per module)
- **Connection Duration**: ~500ms-1s for complete pipeline (3 test scenarios)
- **Throughput**: ~5 SSE events per request
- **Memory**: Negligible (streaming, not buffered)

---

## Error Handling

If an error occurs during pipeline execution:

```json
{
  "type": "error",
  "error": "Pipeline execution failed: <error details>",
  "timestamp": "..."
}
```

The connection will close immediately. Client should handle gracefully.

---

## CORS and Security Notes

- **Endpoint is public** (no auth required) for demo/testing
- **Production**: Consider adding authentication back if needed
- **CORS**: Enabled for `http://localhost:5173` (frontend dev server)
- **Update CORS origins** in `app.py` for production

---

## Integration with Frontend

The frontend (React app) can:
1. Stream decision pipeline in real-time
2. Show module logs as they execute
3. Display final decision with confidence scores
4. Integrate into customer 360 modal
5. Stream live audit trail to dashboard

### Recommended UI Pattern

```
[Scenario 1] [Scenario 2] [Scenario 3]
├─ Loading...
├─ Module 1: Event Ingestion ✓
├─ Module 2: Friction Scoring ✓
├─ Module 3: Customer Context ✓
├─ Module 4: Rules Engine ✓
├─ Module 5: Decision Engine ✓
└─ DECISION: Refund (RULE_CONFIRMED, 75% churn risk)
```

---

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| 401 Unauthorized | Auth still blocking | Verify `/api/simulate-scenario-stream` in `SSE_EXEMPT_ROUTES` |
| Connection timeout | ML models loading slowly | Check `decision_engine.py` model loading |
| Empty stream | No events emitted | Verify `predict_decision()` is being called |
| JSON parse error | Malformed SSE data | Check `stream_generator()` in `app.py` |
