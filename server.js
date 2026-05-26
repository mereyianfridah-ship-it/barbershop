const express = require('express');
const axios = require('axios');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static('.')); // Serve static files

// Store transactions in memory (for simplicity)
const transactions = new Map();

// Get M-Pesa access token
async function getAccessToken() {
    const auth = Buffer.from(`${process.env.CONSUMER_KEY}:${process.env.CONSUMER_SECRET}`).toString('base64');
    const url = process.env.ENVIRONMENT === 'sandbox' 
        ? 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
        : 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials';
    
    try {
        const response = await axios.get(url, {
            headers: { 'Authorization': `Basic ${auth}` }
        });
        return response.data.access_token;
    } catch (error) {
        console.error('Token error:', error.response?.data || error.message);
        return null;
    }
}

// STK Push endpoint
app.post('/api/stkpush', async (req, res) => {
    const { phone, amount, accountReference } = req.body;
    
    console.log(`Processing payment: ${phone} - KES ${amount}`);
    
    const token = await getAccessToken();
    if (!token) {
        return res.json({ success: false, message: 'Failed to authenticate' });
    }
    
    const timestamp = new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14);
    const password = Buffer.from(`${process.env.SHORTCODE}${process.env.PASSKEY}${timestamp}`).toString('base64');
    
    const url = process.env.ENVIRONMENT === 'sandbox'
        ? 'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest'
        : 'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest';
    
    const data = {
        BusinessShortCode: process.env.SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: Math.floor(amount),
        PartyA: phone,
        PartyB: process.env.SHORTCODE,
        PhoneNumber: phone,
        CallBackURL: process.env.CALLBACK_URL,
        AccountReference: accountReference,
        TransactionDesc: `Payment for ${accountReference}`
    };
    
    try {
        const response = await axios.post(url, data, {
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        });
        
        if (response.data.ResponseCode === '0') {
            // Store transaction
            transactions.set(response.data.CheckoutRequestID, {
                status: 'pending',
                resultCode: '1',
                resultDesc: 'Pending',
                phone,
                amount,
                accountReference
            });
            
            res.json({
                success: true,
                checkoutRequestID: response.data.CheckoutRequestID,
                message: 'STK Push sent successfully'
            });
        } else {
            res.json({ success: false, message: response.data.errorMessage || 'STK Push failed' });
        }
    } catch (error) {
        console.error('STK error:', error.response?.data || error.message);
        res.json({ success: false, message: 'Payment request failed' });
    }
});

// Check transaction status
app.get('/api/status/:checkoutRequestID', (req, res) => {
    const transaction = transactions.get(req.params.checkoutRequestID);
    if (transaction) {
        res.json({
            resultCode: transaction.resultCode,
            resultDesc: transaction.resultDesc,
            mpesaReceiptNumber: transaction.receiptNumber || null
        });
    } else {
        res.json({ resultCode: '1', resultDesc: 'Pending' });
    }
});

// Callback endpoint (simulate for demo)
app.post('/callback', (req, res) => {
    console.log('Callback received:', req.body);
    // In production, this would receive real M-Pesa callback
    res.json({ ResultCode: 0, ResultDesc: 'Success' });
});

// Start server
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`
    ═══════════════════════════════════════════════
    ✅ STK Push Server Running!
    📍 URL: http://localhost:${PORT}
    📱 Open index.html in your browser
    ═══════════════════════════════════════════════
    `);
});