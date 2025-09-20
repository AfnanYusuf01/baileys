# QR Code Timeout Handling - Improved Behavior

## **Problem Statement**

When a user creates a new WhatsApp device but doesn't scan the QR code within ~2 minutes, the system would:

- Enter an infinite reconnection loop
- Keep generating new QR codes indefinitely
- Waste server resources
- Confuse users with constantly changing QRs
- Provide no clear feedback when to give up

## **New Solution: Smart QR Timeout Management**

### **How It Works Now:**

#### **1. QR Attempt Tracking**

- Each device gets **maximum 3 QR generation cycles**
- System tracks attempts per session: `this.qrAttempts.set(sessionId, attempts)`
- Attempts reset on successful connection or manual retry

#### **2. Timeout Progression**

```
Attempt 1: Generate QR → Wait ~2 minutes → Timeout
Attempt 2: Generate QR → Wait ~2 minutes → Timeout
Attempt 3: Generate QR → Wait ~2 minutes → Final Timeout
Result: Status changes to "qr_timeout"
```

#### **3. Status Flow**

```
Device Created → "pending" (QR shown)
↓
QR Timeout (Attempt 1) → "reconnecting" (retry)
↓
QR Timeout (Attempt 2) → "reconnecting" (retry)
↓
QR Timeout (Attempt 3) → "qr_timeout" (stop)
```

### **Frontend Integration**

#### **WebSocket Status Updates**

```json
// During QR timeout (will retry)
{
  "type": "connection",
  "sessionId": "user_123_device_test",
  "status": "reconnecting",
  "error": "QR refs attempts ended",
  "reconnectDelay": 2000,
  "attempt": 2,
  "maxAttempts": 3
}

// Final timeout (give up)
{
  "type": "connection",
  "sessionId": "user_123_device_test",
  "status": "qr_timeout",
  "error": "QR code scan timeout - please try again later"
}
```

#### **Frontend Handling**

```javascript
const handleQRTimeout = (data) => {
  if (data.status === "qr_timeout") {
    // Hide QR code
    hideQRCode();

    // Show retry button
    showRetryButton(() => {
      retryDeviceConnection(data.sessionId);
    });

    // Show timeout message
    showMessage("QR code expired. Please try connecting again.");
  }
};

const retryDeviceConnection = async (sessionId) => {
  // Call relogin endpoint to reset attempts
  await fetch(`/api/whatsapp/devices/${deviceId}/login`, {
    method: "POST",
    headers: { "X-API-Token": "test123" },
  });

  // This resets QR attempts and generates fresh QR
};
```

### **API Endpoints for QR Management**

#### **Manual Retry After Timeout**

```bash
# Reset QR attempts and start fresh
POST /api/whatsapp/devices/{deviceId}/login
```

#### **Get Current QR (if available)**

```bash
# Returns QR or timeout status
GET /api/whatsapp/devices/{deviceId}/qr
```

### **User Experience Improvements**

#### **Before (Bad UX):**

- ❌ QR codes change indefinitely
- ❌ No clear timeout indication
- ❌ User confusion about when to give up
- ❌ Server resources wasted
- ❌ No manual retry option

#### **After (Good UX):**

- ✅ Clear 3-attempt limit
- ✅ Definitive "qr_timeout" status
- ✅ Manual retry button after timeout
- ✅ Progress indication (attempt 2/3)
- ✅ Resource conservation
- ✅ Clear user guidance

### **Implementation Details**

#### **QR Attempt Tracking**

```javascript
// In WhatsAppService constructor
this.qrAttempts = new Map(); // Track attempts per session
this.qrTimeouts = new Map(); // Track timeout timers

// In connection handler
const qrAttempts = this.qrAttempts.get(sessionId) || 0;
const maxQRAttempts = 3;

if (qrAttempts >= maxQRAttempts) {
  // Give up
  status = "qr_timeout";
  shouldReconnect = false;
} else {
  // Try again
  this.qrAttempts.set(sessionId, qrAttempts + 1);
  status = "reconnecting";
}
```

#### **Cleanup on Success**

```javascript
// Reset attempts when connected
if (connection === "open") {
  this.qrAttempts.delete(sessionId);
  this.clearQRTimeout(sessionId);
}
```

#### **Manual Retry Support**

```javascript
// In reloginSession method
this.resetQRAttempts(sessionId); // Fresh start
```

### **Configuration Options**

You can adjust timeout behavior in the code:

```javascript
const maxQRAttempts = 3; // Total QR cycles before giving up
const reconnectDelay = 2000; // Wait time between retries (ms)
```

### **Testing the New Behavior**

1. **Create Device**: `POST /api/whatsapp/devices`
2. **Don't Scan QR**: Wait for timeouts
3. **Observe Attempts**: Check WebSocket messages
4. **Final Timeout**: Status becomes "qr_timeout"
5. **Manual Retry**: `POST /api/whatsapp/devices/{id}/login`

### **Benefits**

- **Resource Efficiency**: Stops infinite loops
- **Clear User Feedback**: Definitive timeout status
- **Manual Control**: User can retry when ready
- **Progressive Indication**: Shows attempt progress
- **Clean State Management**: Proper cleanup and reset
