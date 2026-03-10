# Terminal Logging System - Frontend Integration

## Overview
The backend decision pipeline logs are now streamed in real-time to the frontend terminal UI using Server-Sent Events (SSE).

## How It Works

### Backend Flow:
1. **Log Capture** (`log_streaming.py`)
   - Captures stdout/stderr during decision pipeline execution
   - Stores logs in a centralized queue
   - Provides helper functions to send structured log entries

2. **Decision Engine** (`decision_engine.py`)
   - Prints timestamped logs for each module execution
   - Format: `[HH:MM:SS] [Module Name] Input/Output Details`
   - Example output:
     ```
     [05:34:18] [Event Ingestion (Module 1)]
       Input: event_type: churn_risk, severity: high
       Output: normalized_event: True, severity_score: 0.8
     ```

3. **Twilio Service** (`twilio_service.py`)
   - Logs message sending process with acknowledgments
   - Tracks: INITIATED → SENT/FAILED/SKIPPED states
   - Includes timestamps and message SIDs for audit trail

4. **SSE Stream** (`app.py` - process-stream endpoint)
   - Captures all stdout during prediction execution
   - Sends three types of SSE events:
     - `event: start` - Pipeline started
     - `event: log` - Backend logs (timestamped)
     - `event: module_complete` - Module execution results
     - `event: decision_complete` - Final decision with notification
     - `event: error` - Error events

### Frontend Flow:
1. **Event Listeners** (`App.tsx`)
   - Listens for `log` events from SSE stream
   - Parses log data and adds to terminal state
   - Maintains list of terminal logs

2. **Terminal Display** (`Terminal.tsx`)
   - Displays logs with proper color coding
   - Shows timestamps in HH:MM:SS format
   - Auto-scrolls to latest entry
   - Supports clearing logs

## Example Terminal Output (Frontend)

```
[05:34:18] Initiating message sending to Lakshana Gopu (+918220117120) for action: credit
[05:34:18] [Event Ingestion (Module 1)]
  Input: event_type: churn_risk, severity: high
  Output: normalized_event: True, severity_score: 0.8
[05:34:19] [Friction Scoring (Module 2)]
  Input: event_type: churn_risk, past_issues: 3
  Output: friction_score: 0.75, risk_level: high
[05:34:19] Message successfully sent to Lakshana Gopu. SID: SM421288f590... Status: queued
[05:34:19] Decision: credit (RULE_CONFIRMED)
```

## Event Flow Diagram

```
Backend Decision Pipeline
    ↓
[stdout/stderr]
    ↓
LogCaptureBuffer (captures all prints)
    ↓
SSE Stream (event: log)
    ↓
Frontend EventSource
    ↓
App.tsx (eventSource.addEventListener('log'))
    ↓
setTerminalLogs(state update)
    ↓
Terminal.tsx (displays logs)
    ↓
UI Terminal Panel
```

## Key Features

✅ **Real-time Streaming**: Logs appear in UI as they're generated
✅ **Timestamped**: Every log entry includes HH:MM:SS timestamp
✅ **Color Coded**: Different event types have different colors
✅ **Auto-scroll**: Terminal automatically scrolls to latest entry
✅ **Clearable**: Users can clear terminal history
✅ **Full Audit Trail**: All operations logged with SIDs and details

## Integration Points

1. **Backend Logs** → `log_streaming.py` (capture)
2. **SSE Streaming** → `app.py` (transmit via HTTP)
3. **Frontend Parsing** → `App.tsx` (receive & state)
4. **UI Display** → `Terminal.tsx` (render)

## Configuration

- Terminal Panel: Right sidebar, slide-out behavior
- Log Colors:
  - Blue: Events (log)
  - Cyan: Module completions
  - Green: Final decisions
  - Red: Errors
  - Gray: General logs

## Testing

To see the logs in action:
1. Start Flask backend
2. Open UI and navigate to "Scenario Input"
3. Submit a scenario
4. Terminal panel (bottom-right icon) will show real-time logs
5. Logs match backend terminal output exactly
