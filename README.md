BullsEye - Merged Deliverable
=============================

This project contains both the Node.js backend and the FastAPI ML microservice integrated so the Node backend calls the ML service locally and saves risk predictions into MySQL.

Structure:
- BullsEye/
  - app.js (Node/Express backend)
  - package.json
  - .env.example
  - db-init.sql
  - ml_service/
    - app.py (FastAPI)
    - requirements.txt
    - Dockerfile
    - portfolio_risk_model.pkl (placeholder)

Quick setup
-----------

1) Initialize database:
   mysql -u root -p < BullsEye/db-init.sql

2) Install Node dependencies:
   cd BullsEye
   npm install

3) (Optional) Create Python virtualenv and install ML deps if you will run ML service separately:
   cd ml_service
   python -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt

4) Start both services:
   Option A - run concurrently (requires npm install --save-dev concurrently):
     npm run start:all
     # This runs the ML service (uvicorn on port 8000) and the Node backend (port 5002)

   Option B - start ML then Node in separate terminals:
     # Terminal 1
     cd ml_service
     uvicorn app:app --reload --port 8000
     # Terminal 2
     cd ..
     npm start

API Endpoints & Examples
------------------------

1) POST /login
Request:
{ "name": "Test User", "email": "test@example.com" }

Response:
{ "success": true, "user": { "id": 1, "name": "Test User", "email": "test@example.com" } }

2) POST /portfolio/add
Request:
{ "user_id": 1, "symbol": "AAPL", "shares": 10, "avg_price": 175.5 }

Response (example):
{ "success": true, "portfolio": [...], "risk_prediction": "High" }

3) GET /portfolio/:userId
Response: user's portfolio with transactions.

4) DELETE /portfolio/remove
Request:
{ "portfolio_id": 1 }
Response:
{ "success": true, "removedId": 1 }

Notes
-----
- Put your real `portfolio_risk_model.pkl` into `ml_service/` to enable the real ML model. If missing, a fallback rule-based predictor is used.
- Replace `.env.example` with `.env` and set DB_PASS to your MySQL password.
- The Node backend calls ML_URL (default http://localhost:8000/predictRisk) after adding portfolio items and stores the returned risk in `risk_scores` table.

