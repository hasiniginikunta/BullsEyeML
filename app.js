// app.js - Express backend (sample) connecting to MySQL using mysql2 and dotenv
require('dotenv').config();
const express = require('express');
const mysql = require('mysql2/promise');
const fetch = require('node-fetch'); // node 18+ has fetch but include for older
const app = express();
app.use(express.json());

// Create a MySQL pool using .env variables
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'portfolio_db',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// POST /login -> signup or login (simple upsert by email)
app.post('/login', async (req, res) => {
  try {
    const { name, email } = req.body;
    if (!email) return res.status(400).json({ error: 'email required' });
    const conn = await pool.getConnection();
    try {
      // Insert user if not exists
      const [rows] = await conn.query('SELECT * FROM users WHERE email = ?', [email]);
      let user;
      if (rows.length === 0) {
        const [r] = await conn.query('INSERT INTO users (name, email) VALUES (?, ?)', [name || null, email]);
        user = { id: r.insertId, name: name || null, email };
      } else {
        user = rows[0];
      }
      res.json({ success: true, user });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server error' });
  }
});

// POST /portfolio/add -> add stock and transaction, then compute risk via ML service
app.post('/portfolio/add', async (req, res) => {
  try {
    const { user_id, symbol, shares, avg_price } = req.body;
    if (!user_id || !symbol || !shares || !avg_price) return res.status(400).json({ error: 'missing fields' });
    const conn = await pool.getConnection();
    try {
      // Insert into portfolio
      const [p] = await conn.query(
        'INSERT INTO portfolio (user_id, symbol, shares, avg_price) VALUES (?, ?, ?, ?)',
        [user_id, symbol, shares, avg_price]
      );
      const portfolioId = p.insertId;
      // Insert transaction
      await conn.query(
        'INSERT INTO transactions (portfolio_id, type, shares, price) VALUES (?, ?, ?, ?)',
        [portfolioId, 'BUY', shares, avg_price]
      );
      // Fetch portfolio with transactions
      const [portRows] = await conn.query('SELECT * FROM portfolio WHERE user_id = ?', [user_id]);
      for (const pr of portRows) {
        const [trs] = await conn.query('SELECT * FROM transactions WHERE portfolio_id = ?', [pr.id]);
        pr.transactions = trs;
      }

      // Prepare features for ML service (example aggregation)
      // For demo purposes compute simple features:
      // avg_beta: assume 1.0 for each stock (placeholder)
      // volatility: compute sample volatility as 0.2
      // portfolio_size: number of distinct symbols
      // total_value: sum(shares * avg_price)
      const avg_beta = 1.0;
      const volatility = 0.2;
      const portfolio_size = portRows.length;
      let total_value = 0;
      for (const pitem of portRows) total_value += Number(pitem.shares) * Number(pitem.avg_price);

      // Call ML service at localhost:8000/predictRisk
      let prediction = null;
      try {
        const mlRes = await fetch(process.env.ML_URL || 'http://localhost:8000/predictRisk', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ avg_beta, volatility, portfolio_size, total_value })
        });
        const mlJson = await mlRes.json();
        prediction = mlJson.prediction;
        // Save into risk_scores table
        await conn.query('INSERT INTO risk_scores (user_id, score) VALUES (?, ?)', [user_id, prediction]);
      } catch (e) {
        console.error('ML service error', e);
      }

      res.json({ success: true, portfolio: portRows, risk_prediction: prediction });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server error' });
  }
});

// DELETE /portfolio/remove -> remove a portfolio item by id
app.delete('/portfolio/remove', async (req, res) => {
  try {
    const { portfolio_id } = req.body;
    if (!portfolio_id) return res.status(400).json({ error: 'portfolio_id required' });
    const conn = await pool.getConnection();
    try {
      await conn.query('DELETE FROM portfolio WHERE id = ?', [portfolio_id]);
      res.json({ success: true, removedId: portfolio_id });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server error' });
  }
});

// GET /portfolio/:userId -> fetch portfolio
app.get('/portfolio/:userId', async (req, res) => {
  try {
    const userId = req.params.userId;
    const conn = await pool.getConnection();
    try {
      const [portRows] = await conn.query('SELECT * FROM portfolio WHERE user_id = ?', [userId]);
      for (const pr of portRows) {
        const [trs] = await conn.query('SELECT * FROM transactions WHERE portfolio_id = ?', [pr.id]);
        pr.transactions = trs;
      }
      res.json({ userId, portfolio: portRows });
    } finally {
      conn.release();
    }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'server error' });
  }
});

const PORT = process.env.PORT || 5002;
app.listen(PORT, () => console.log('Server running on port', PORT));
