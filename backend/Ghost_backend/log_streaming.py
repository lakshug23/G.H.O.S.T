"""
Log Streaming Service
Captures and streams logs from backend modules to frontend via SSE.
"""

import threading
import queue
import json
import sys
from datetime import datetime
from io import StringIO
from contextlib import redirect_stdout, redirect_stderr

# Global log queue for streaming
_log_queue = queue.Queue()
_original_stdout = sys.stdout
_original_stderr = sys.stderr


class LogCapture(StringIO):
    """
    Custom StringIO that captures writes and adds them to the log queue.
    """
    def write(self, message):
        if message and message.strip():
            log_entry = {
                'timestamp': datetime.now().strftime("%H:%M:%S"),
                'message': message.strip(),
                'type': 'log'
            }
            _log_queue.put(log_entry)
        return super().write(message)


def start_log_capture():
    """
    Start capturing stdout and stderr to the log queue.
    """
    global log_capture
    log_capture = LogCapture()
    sys.stdout = log_capture
    return log_capture


def stop_log_capture():
    """
    Stop capturing logs and restore original stdout/stderr.
    """
    global log_capture
    sys.stdout = _original_stdout
    sys.stderr = _original_stderr


def get_log_queue():
    """
    Get the log queue for streaming logs.
    """
    return _log_queue


def clear_log_queue():
    """
    Clear all pending logs from the queue.
    """
    global _log_queue
    while not _log_queue.empty():
        try:
            _log_queue.get_nowait()
        except queue.Empty:
            break


def send_log(message: str, log_type: str = 'log'):
    """
    Send a log message to the queue.
    
    Args:
        message (str): Log message
        log_type (str): Type of log (log, event, error, etc.)
    """
    log_entry = {
        'timestamp': datetime.now().strftime("%H:%M:%S"),
        'message': message,
        'type': log_type
    }
    _log_queue.put(log_entry)


def get_logs_generator():
    """
    Generator that yields logs from the queue.
    Used for SSE streaming.
    """
    while True:
        try:
            log_entry = _log_queue.get(timeout=0.1)
            yield log_entry
        except queue.Empty:
            continue
        except GeneratorExit:
            break


def format_log_for_sse(log_entry: dict) -> str:
    """
    Format a log entry for SSE transmission.
    
    Args:
        log_entry (dict): Log entry from queue
    
    Returns:
        str: SSE-formatted event string
    """
    return f"event: log\ndata: {json.dumps(log_entry)}\n\n"
