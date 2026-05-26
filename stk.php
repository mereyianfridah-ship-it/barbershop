<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, GET');
header('Access-Control-Allow-Headers: Content-Type');

// Configuration
define('CONSUMER_KEY', 'YOUR_CONSUMER_KEY');
define('CONSUMER_SECRET', 'YOUR_CONSUMER_SECRET');
define('PASSKEY', 'YOUR_PASSKEY');
define('SHORTCODE', '174379');
define('ENVIRONMENT', 'sandbox'); // sandbox or production
define('CALLBACK_URL', 'https://your-domain.com/callback.php');

// Get access token
function getAccessToken() {
    $credentials = base64_encode(CONSUMER_KEY . ':' . CONSUMER_SECRET);
    $url = ENVIRONMENT === 'sandbox' 
        ? 'https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials'
        : 'https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials';
    
    $curl = curl_init();
    curl_setopt($curl, CURLOPT_URL, $url);
    curl_setopt($curl, CURLOPT_HTTPHEADER, array('Authorization: Basic ' . $credentials));
    curl_setopt($curl, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($curl, CURLOPT_SSL_VERIFYPEER, false);
    
    $response = curl_exec($curl);
    curl_close($curl);
    
    $result = json_decode($response);
    return $result->access_token ?? null;
}

// Handle STK Push request
if ($_SERVER['REQUEST_METHOD'] === 'POST' && $_SERVER['REQUEST_URI'] === '/api/stkpush') {
    $input = json_decode(file_get_contents('php://input'), true);
    $phone = $input['phone'];
    $amount = $input['amount'];
    $accountReference = $input['accountReference'];
    
    $token = getAccessToken();
    if (!$token) {
        echo json_encode(['success' => false, 'message' => 'Authentication failed']);
        exit;
    }
    
    $timestamp = date('YmdHis');
    $password = base64_encode(SHORTCODE . PASSKEY . $timestamp);
    
    $url = ENVIRONMENT === 'sandbox'
        ? 'https://sandbox.safaricom.co.ke/mpesa/stkpush/v1/processrequest'
        : 'https://api.safaricom.co.ke/mpesa/stkpush/v1/processrequest';
    
    $data = [
        'BusinessShortCode' => SHORTCODE,
        'Password' => $password,
        'Timestamp' => $timestamp,
        'TransactionType' => 'CustomerPayBillOnline',
        'Amount' => (int)$amount,
        'PartyA' => $phone,
        'PartyB' => SHORTCODE,
        'PhoneNumber' => $phone,
        'CallBackURL' => CALLBACK_URL,
        'AccountReference' => $accountReference,
        'TransactionDesc' => 'Payment for ' . $accountReference
    ];
    
    $curl = curl_init();
    curl_setopt($curl, CURLOPT_URL, $url);
    curl_setopt($curl, CURLOPT_HTTPHEADER, array('Content-Type: application/json', 'Authorization:Bearer ' . $token));
    curl_setopt($curl, CURLOPT_RETURNTRANSFER, true);
    curl_setopt($curl, CURLOPT_POST, true);
    curl_setopt($curl, CURLOPT_POSTFIELDS, json_encode($data));
    curl_setopt($curl, CURLOPT_SSL_VERIFYPEER, false);
    
    $response = curl_exec($curl);
    curl_close($curl);
    
    $result = json_decode($response);
    
    if (isset($result->ResponseCode) && $result->ResponseCode == '0') {
        echo json_encode([
            'success' => true,
            'checkoutRequestID' => $result->CheckoutRequestID,
            'message' => 'STK Push sent successfully'
        ]);
    } else {
        echo json_encode([
            'success' => false,
            'message' => $result->errorMessage ?? 'STK Push failed'
        ]);
    }
    exit;
}

// Handle status check
if ($_SERVER['REQUEST_METHOD'] === 'GET' && preg_match('/\/api\/status\/(.+)/', $_SERVER['REQUEST_URI'], $matches)) {
    // In production, query database
    echo json_encode([
        'resultCode' => '1',
        'resultDesc' => 'Pending'
    ]);
    exit;
}

// Default response
echo json_encode(['error' => 'Invalid endpoint']);
?>