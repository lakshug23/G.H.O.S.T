import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    SECRET_KEY = os.environ.get('SECRET_KEY') or 'dev-secret-key-change-in-production'
    SQLALCHEMY_DATABASE_URI = os.environ.get('DATABASE_URL') or 'sqlite:///ghost.db'
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # Mock API keys for external services (optional)
    MOCK_CRM_API_KEY = 'mock-crm-key'
    MOCK_LOGISTICS_API_KEY = 'mock-logistics-key'
    
    # ML Model Configuration
    ML_MODEL_PATH = os.environ.get('ML_MODEL_PATH') or 'xgboost_model.pkl'
    ML_TIER_ENCODER_PATH = os.environ.get('ML_TIER_ENCODER_PATH') or 'tier_encoder.pkl'
    ML_COMM_ENCODER_PATH = os.environ.get('ML_COMM_ENCODER_PATH') or 'comm_encoder.pkl'
    ML_ACTION_ENCODER_PATH = os.environ.get('ML_ACTION_ENCODER_PATH') or 'action_encoder.pkl'
    
    # Feature Flags
    ML_FALLBACK_ENABLED = os.environ.get('ML_FALLBACK_ENABLED', 'true').lower() == 'true'
    # When ML_FALLBACK_ENABLED is true, system uses decision rules if ML models fail to load
    
    # Twilio Configuration (for SMS messaging)
    TWILIO_ACCOUNT_SID = os.environ.get('TWILIO_ACCOUNT_SID', 'AC_MOCK_SID_FOR_DEMO')
    TWILIO_AUTH_TOKEN = os.environ.get('TWILIO_AUTH_TOKEN', 'mock_token_for_demo')
    TWILIO_PHONE_NUMBER = os.environ.get('TWILIO_PHONE_NUMBER', '+1234567890')
    TWILIO_ENABLED = os.environ.get('TWILIO_ENABLED', 'false').lower() == 'true'