# app.py - FastAPI ML prediction service
from fastapi import FastAPI
from pydantic import BaseModel
import joblib
import os

app = FastAPI(title='Portfolio Risk Prediction Service')

MODEL_PATH = os.path.join(os.path.dirname(__file__), 'portfolio_risk_model.pkl')

class Features(BaseModel):
    avg_beta: float
    
    volatility: float
    portfolio_size: int
    total_value: float

# Load model at startup
model = None
if os.path.exists(MODEL_PATH) and os.path.getsize(MODEL_PATH) > 0:
    model = joblib.load(MODEL_PATH)
else:
    # If model is missing, use a simple fallback rule-based classifier
    def fallback_predict(X):
        avg_beta, volatility, size, total = X
        score = 0
        if avg_beta > 1.2: score += 1
        if volatility > 0.25: score += 1
        if total < 10000: score += 1
        return ['Low','Medium','High'][min(score,2)]
    model = None
    fallback = fallback_predict

@app.post('/predictRisk')
def predict_risk(features: Features):
    data = [[features.avg_beta, features.volatility, features.portfolio_size, features.total_value]]
    if os.path.exists(MODEL_PATH) and os.path.getsize(MODEL_PATH) > 0:
        pred = model.predict(data)[0]
    else:
        pred = fallback((features.avg_beta, features.volatility, features.portfolio_size, features.total_value))
    return { "prediction": pred }
