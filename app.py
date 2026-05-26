from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import requests
import base64
import os
from datetime import datetime

app = Flask(__name__, static_url_path='', static_folder='.')
CORS(app)

# Configuration
CONSUMER_KEY = "YOUR_CONSUMER_KEY"
CONSUMER_SECRET = "YOUR_CONSUMER_SECRET"
PASSKEY = "YOUR_PASSKEY"
SHORTCODE = "174379"
ENVIRONMENT = "sandbox"  # sandbox or production
CALLBACK_URL = "https://your-domain.com/callback"

# Store transactions in memory
transactions = {}

def get_access_token():
    auth = base64.b64encode(f"{CONSUMER_KEY}:{CONSUMER_SECRET}".encode()).decode()
    url = "https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials" if ENVIRONMENT == "sandbox" else "https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials"
    
    try:
        response = requests.get(url, headers={'Authorization': f'Basic {auth}'})
        return response.json().get('access_token')
    except Exception as e:
        print(f"Token error: {e}")
        return None

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/api/stkpush', methods=['POST'])
def stk_push():
    data = request.json
    phone = data['phone']
    amount = data['amount']
    account_reference = data['accountReference']
    
    print(f"Processing: {phone} - KES {amount}")
    
    token = get_access_token()
    if not token:
        return jsonify({'success': False, 'message': 'Authentication failed'})
    
    timestamp = datetime.now().strftime('%Y%m%d%H%M%S')
    password = base64.b64encode(f"{SHORTCODE}{PASSKEY}{timestamp}".encode()).decode()
    
    url = "https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest" if ENVIRONMENT == "sandbox" else "https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest"
    
    payload = {
        'BusinessShortCode': SHORTCODE,
        'Password': password,
        'Timestamp': timestamp,
        'TransactionType': 'CustomerPayBillOnline',
        'Amount': int(amount),
        'PartyA': phone,
        'PartyB': SHORTCODE,
        'PhoneNumber': phone,
        'CallBackURL': CALLBACK_URL,
        'AccountReference': account_reference,
        'TransactionDesc': f'Payment for {account_reference}'
    }
    
    try:
        response = requests.post(url, json=payload, headers={
            'Authorization': f'Bearer {token}',
            'Content-Type': 'application/json'
        })
        
        result = response.json()
        
        if result.get('ResponseCode') == '0':
            checkout_id = result['CheckoutRequestID']
            transactions[checkout_id] = {
                'status': 'pending',
                'resultCode': '1',
                'resultDesc': 'Pending'
            }
            
            return jsonify({
                'success': True,
                'checkoutRequestID': checkout_id,
                'message': 'STK Push sent successfully'
            })
        else:
            return jsonify({'success': False, 'message': result.get('errorMessage', 'STK Push failed')})
    except Exception as e:
        print(f"STK error: {e}")
        return jsonify({'success': False, 'message': 'Payment request failed'})

@app.route('/api/status/<checkout_id>', methods=['GET'])
def check_status(checkout_id):
    transaction = transactions.get(checkout_id, {'resultCode': '1', 'resultDesc': 'Pending'})
    return jsonify(transaction)

if __name__ == '__main__':
    app.run(port=3000, debug=True)