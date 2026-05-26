document.getElementById('paymentForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const phone = document.getElementById('phone').value;
    const amount = document.getElementById('amount').value;
    const account = document.getElementById('account').value;
    const messageDiv = document.getElementById('message');
    const payBtn = document.getElementById('payBtn');
    
    // Validate phone number
    if (!phone.match(/^254[17]\d{8}$/)) {
        showMessage('Please enter valid phone number (format: 254712345678)', 'error');
        return;
    }
    
    if (amount < 1) {
        showMessage('Amount must be at least 1 KES', 'error');
        return;
    }
    
    if (!account) {
        showMessage('Please enter account reference', 'error');
        return;
    }
    
    // Disable button and show loading
    payBtn.disabled = true;
    payBtn.textContent = 'Processing...';
    showMessage('Sending STK Push. Please check your phone...', 'info');
    
    try {
        const response = await fetch('http://localhost:3000/api/stkpush', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone, amount: parseFloat(amount), accountReference: account })
        });
        
        const data = await response.json();
        
        if (data.success) {
            showMessage('STK Push sent! Enter your PIN on M-Pesa prompt.', 'success');
            // Poll for status
            pollStatus(data.checkoutRequestID);
        } else {
            showMessage(data.message || 'Payment failed. Try again.', 'error');
            payBtn.disabled = false;
            payBtn.textContent = 'Pay with M-Pesa';
        }
    } catch (error) {
        showMessage('Network error. Is the server running?', 'error');
        payBtn.disabled = false;
        payBtn.textContent = 'Pay with M-Pesa';
    }
});

async function pollStatus(checkoutRequestID) {
    let attempts = 0;
    const interval = setInterval(async () => {
        attempts++;
        
        try {
            const response = await fetch(`http://localhost:3000/api/status/${checkoutRequestID}`);
            const data = await response.json();
            
            if (data.resultCode === '0') {
                clearInterval(interval);
                showMessage('✅ Payment successful! Thank you.', 'success');
                document.getElementById('paymentForm').reset();
                document.getElementById('payBtn').disabled = false;
                document.getElementById('payBtn').textContent = 'Pay with M-Pesa';
            } else if (data.resultCode && data.resultCode !== '1') {
                clearInterval(interval);
                showMessage(`❌ Payment failed: ${data.resultDesc}`, 'error');
                document.getElementById('payBtn').disabled = false;
                document.getElementById('payBtn').textContent = 'Pay with M-Pesa';
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
        
        if (attempts >= 30) {
            clearInterval(interval);
            showMessage('Timeout. Check transaction status in M-Pesa.', 'info');
            document.getElementById('payBtn').disabled = false;
            document.getElementById('payBtn').textContent = 'Pay with M-Pesa';
        }
    }, 2000);
}

function showMessage(msg, type) {
    const messageDiv = document.getElementById('message');
    messageDiv.textContent = msg;
    messageDiv.className = `message ${type}`;
    setTimeout(() => {
        if (messageDiv.className === `message ${type}`) {
            messageDiv.style.display = 'none';
            messageDiv.className = 'message';
        }
    }, 10000);
}