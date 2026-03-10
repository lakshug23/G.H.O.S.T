from functools import wraps
from flask import request, jsonify

# Mock token validation – in production use OAuth2/JWT
VALID_TOKENS = {'mock-token-for-demo': 'admin'}

# Routes that bypass authentication (e.g., Server-Sent Events, streaming endpoints)
# Add SSE endpoint paths here to exclude them from require_auth
SSE_EXEMPT_ROUTES = {
    '/api/stream',
    '/api/live-feed/stream',
    '/api/events/stream',
    '/api/simulate-scenario-stream',
}

def require_auth(f):
    """
    Authentication decorator that validates Bearer tokens.
    Exempt routes (SSE, streaming) should NOT use this decorator.
    See SSE_EXEMPT_ROUTES for routes that should skip auth.
    """
    @wraps(f)
    def decorated(*args, **kwargs):
        # Check if current path is exempt
        if request.path in SSE_EXEMPT_ROUTES:
            return f(*args, **kwargs)
        
        auth_header = request.headers.get('Authorization')
        if not auth_header or not auth_header.startswith('Bearer '):
            return jsonify({'error': 'Missing or invalid token'}), 401
        token = auth_header.split(' ')[1]
        if token not in VALID_TOKENS:
            return jsonify({'error': 'Invalid token'}), 401
        # Optionally attach user role to request
        request.user_role = VALID_TOKENS[token]
        return f(*args, **kwargs)
    return decorated