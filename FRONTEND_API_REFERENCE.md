# WhatsApp REST API - Frontend Developer Reference

> **Complete API Reference with Detailed Request/Response Schemas**
>
> Base URL: `http://localhost:3000`
>
> Authentication: `X-API-Token: test123`

## 📋 Quick Reference

| Method | Endpoint                                        | Purpose            | Status |
| ------ | ----------------------------------------------- | ------------------ | ------ |
| POST   | `/api/whatsapp/devices`                         | Create new device  | ✅     |
| GET    | `/api/whatsapp/users/{userId}/devices`          | List user devices  | ✅     |
| GET    | `/api/whatsapp/devices/{deviceId}`              | Get device details | ✅     |
| GET    | `/api/whatsapp/devices/{deviceId}/qr`           | Get QR code        | ✅     |
| POST   | `/api/whatsapp/devices/{deviceId}/connect`      | Connect device     | ✅     |
| POST   | `/api/whatsapp/devices/{deviceId}/disconnect`   | Disconnect device  | ✅     |
| POST   | `/api/whatsapp/devices/{deviceId}/relogin`      | Relogin device     | ✅     |
| DELETE | `/api/whatsapp/devices/{deviceId}`              | Delete device      | ✅     |
| POST   | `/api/whatsapp/devices/{deviceId}/send-message` | Send message       | ✅     |

---

## 🔐 Authentication

**Header Required:**

```
X-API-Token: test123
```

**Error Response (401):**

```json
{
  "error": "Invalid API token"
}
```

---

## 📱 Device Management

### 1. Create Device

**Endpoint:** `POST /api/whatsapp/devices`

**Request Body:**

```json
{
  "userId": 123, // Required: Authenticated user's numeric ID
  "alias": "string" // Required: Human-readable device name
}
```

**Field Descriptions:**

- `userId`: Numeric ID of the authenticated user (from frontend auth data)
- `alias`: Display name for the device (e.g., "My Phone", "Work Device")

**Success Response (201):**

```json
{
  "message": "Device created successfully",
  "device": {
    "id": 1, // Auto-generated device ID
    "userId": 123, // User identifier provided
    "alias": "test_device3", // Device alias provided
    "status": "pending", // Device connection status
    "sessionId": "user_123_device_test_device3", // Internal session ID
    "createdAt": "2025-06-09T16:00:00.000Z", // Creation timestamp
    "updatedAt": "2025-06-09T16:00:00.000Z" // Last update timestamp
  },
  "wsEndpoint": "ws://localhost:3001?token=test123" // WebSocket endpoint for QR updates
}
```

**Error Responses:**

```json
// 400 - Missing required fields
{
  "error": "userId and alias are required"
}

// 500 - Server error
{
  "error": "Failed to create device: [error details]"
}
```

**Frontend Implementation:**

```javascript
const createDevice = async (userId, alias) => {
  const response = await fetch("http://localhost:3000/api/whatsapp/devices", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Token": "test123",
    },
    body: JSON.stringify({ userId, alias }),
  });

  const data = await response.json();

  if (response.ok) {
    // Connect to WebSocket for QR code updates
    connectWebSocket(data.wsEndpoint, data.device.sessionId);
    return data.device;
  } else {
    throw new Error(data.error);
  }
};

// Example: Get userId from authenticated user data
const handleCreateDevice = async (alias) => {
  // Get authenticated user data from your auth system
  const currentUser = getCurrentUser(); // Your auth function
  const userId = currentUser.id; // Numeric ID from user object

  return await createDevice(userId, alias);
};
```

---

### 2. Get User Devices

**Endpoint:** `GET /api/whatsapp/users/{userId}/devices`

**Path Parameters:**

- `userId`: User identifier (number)

**Success Response (200):**

```json
{
  "devices": [
    {
      "id": 1,
      "userId": 123,
      "alias": "test_device3",
      "status": "connected", // pending | connecting | connected | disconnected
      "sessionId": "user_123_device_test_device3",
      "createdAt": "2025-06-09T16:00:00.000Z",
      "updatedAt": "2025-06-09T16:05:00.000Z"
    }
  ]
}
```

**Status Values:**

- `pending`: Device created, waiting for QR scan
- `connecting`: QR scanned, establishing connection
- `connected`: Fully connected and ready
- `disconnected`: Temporarily disconnected
- `disconnecting`: In process of disconnecting

**Error Response (404):**

```json
{
  "error": "No devices found for user"
}
```

---

### 3. Get Device Details

**Endpoint:** `GET /api/whatsapp/devices/{deviceId}`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Success Response (200):**

```json
{
  "device": {
    "id": 1,
    "userId": 123,
    "alias": "test_device3",
    "status": "connected",
    "sessionId": "user_123_device_test_device3",
    "phoneNumber": "+1234567890", // Available when connected
    "lastSeen": "2025-06-09T16:05:00.000Z", // Last activity timestamp
    "createdAt": "2025-06-09T16:00:00.000Z",
    "updatedAt": "2025-06-09T16:05:00.000Z"
  }
}
```

**Error Response (404):**

```json
{
  "error": "Device not found"
}
```

---

### 4. Get QR Code

**Endpoint:** `GET /api/whatsapp/devices/{deviceId}/qr`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Success Response (200):**

```json
{
  "qr": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...", // Base64 QR image
  "sessionId": "user_123_device_test_device3",
  "status": "pending",
  "message": "QR code generated successfully"
}
```

**Error Responses:**

```json
// 404 - Device not found
{
  "error": "Device not found"
}

// 400 - QR not available
{
  "error": "QR code not available for this device status"
}
```

**Frontend Implementation:**

```javascript
const getQRCode = async (deviceId) => {
  const response = await fetch(
    `http://localhost:3000/api/whatsapp/devices/${deviceId}/qr`,
    {
      headers: { "X-API-Token": "test123" },
    }
  );

  const data = await response.json();

  if (response.ok) {
    // Display QR code in image element
    document.getElementById("qr-code").src = data.qr;
    return data;
  } else {
    throw new Error(data.error);
  }
};
```

---

### 5. Connect Device

**Endpoint:** `POST /api/whatsapp/devices/{deviceId}/connect`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Success Response (200):**

```json
{
  "message": "Device connection initiated",
  "device": {
    "id": 1,
    "status": "connecting",
    "sessionId": "user_123_device_test_device3"
  },
  "wsEndpoint": "ws://localhost:3001?token=test123"
}
```

**Error Responses:**

```json
// 404 - Device not found
{
  "error": "Device not found"
}

// 400 - Already connected
{
  "error": "Device is already connected"
}
```

---

### 6. Disconnect Device

**Endpoint:** `POST /api/whatsapp/devices/{deviceId}/disconnect`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Success Response (200):**

```json
{
  "message": "Device disconnected successfully",
  "device": {
    "id": 1,
    "status": "disconnected",
    "sessionId": "user_123_device_test_device3",
    "disconnectedAt": "2025-06-09T16:10:00.000Z"
  }
}
```

**Note:** Disconnect preserves the device record and credentials. Use for temporary disconnections.

---

### 7. Relogin Device

**Endpoint:** `POST /api/whatsapp/devices/{deviceId}/relogin`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Success Response (200):**

```json
{
  "message": "Device relogin initiated",
  "device": {
    "id": 1,
    "status": "pending",
    "sessionId": "user_123_device_test_device3"
  },
  "wsEndpoint": "ws://localhost:3001?token=test123"
}
```

**Use Cases:**

- Session expired
- Connection conflicts
- Authentication issues

**Note:** Relogin clears credentials and generates new QR code.

---

### 8. Delete Device

**Endpoint:** `DELETE /api/whatsapp/devices/{deviceId}`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Success Response (200):**

```json
{
  "message": "Device deleted successfully",
  "deviceId": 1
}
```

**Warning:** Delete permanently removes device and all associated data.

---

## 💬 Messaging

### Send Message

**Endpoint:** `POST /api/whatsapp/devices/{deviceId}/send-message`

**Path Parameters:**

- `deviceId`: Device ID (integer)

**Request Body:**

```json
{
  "phone": "string", // Required: Recipient phone number
  "message": "string", // Required: Message text
  "type": "text" // Optional: Message type (default: "text")
}
```

**Field Descriptions:**

- `phone`: Phone number with country code (e.g., "1234567890" or "+1234567890")
- `message`: Text message content (max 4096 characters)
- `type`: Message type - currently supports "text"

**Success Response (200):**

```json
{
  "success": true,
  "messageId": "msg_12345",
  "recipient": "1234567890",
  "message": "Hello World",
  "timestamp": "2025-06-09T16:15:00.000Z"
}
```

**Error Responses:**

```json
// 400 - Invalid phone number
{
  "error": "Invalid phone number format"
}

// 400 - Device not connected
{
  "error": "Device is not connected"
}

// 500 - Send failed
{
  "error": "Failed to send message: [details]"
}
```

---

## 🔌 WebSocket Integration

### Connection Setup

**WebSocket URL:** `ws://localhost:3001?token=test123`

**Frontend Connection:**

```javascript
const connectWebSocket = (wsEndpoint, sessionId) => {
  const ws = new WebSocket(wsEndpoint);

  ws.onopen = function () {
    console.log("Connected to WebSocket server");

    // Subscribe to device updates
    ws.send(
      JSON.stringify({
        type: "subscribe",
        sessionId: sessionId,
      })
    );
  };

  ws.onmessage = function (event) {
    const data = JSON.parse(event.data);
    handleWebSocketMessage(data);
  };

  ws.onerror = function (error) {
    console.error("WebSocket error:", error);
  };

  ws.onclose = function () {
    console.log("WebSocket connection closed");
    // Implement reconnection logic if needed
  };

  return ws;
};
```

### WebSocket Message Types

#### 1. QR Code Update

```json
{
  "type": "qr",
  "sessionId": "user_123_device_test_device3",
  "qr": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...",
  "timestamp": "2025-06-09T16:05:00.000Z"
}
```

#### 2. Connection Status Update

```json
{
  "type": "connection",
  "sessionId": "user_123_device_test_device3",
  "status": "connected",
  "hasQR": false,
  "disconnectReason": null,
  "statusCode": null,
  "timestamp": "2025-06-09T16:05:00.000Z"
}
```

#### 3. Incoming Message Notification

```json
{
  "type": "message",
  "sessionId": "user_123_device_test_device3",
  "from": "1234567890",
  "message": "Hello!",
  "timestamp": "2025-06-09T16:05:00.000Z"
}
```

### Message Handler Implementation

```javascript
const handleWebSocketMessage = (data) => {
  switch (data.type) {
    case "qr":
      // Update QR code display
      document.getElementById("qr-code").src = data.qr;
      showQRSection();
      break;

    case "connection":
      // Update connection status
      updateDeviceStatus(data.sessionId, data.status);

      if (data.status === "connected") {
        hideQRSection();
        showConnectedState();
      }
      break;

    case "message":
      // Handle incoming message
      displayIncomingMessage(data);
      break;

    default:
      console.log("Unknown message type:", data.type);
  }
};
```

---

## 🎯 Frontend Integration Examples

### Complete Device Setup Flow

```javascript
class WhatsAppDeviceManager {
  constructor() {
    this.ws = null;
    this.currentDevice = null;
  }

  async createAndSetupDevice(userId, alias) {
    try {
      // Step 1: Create device
      const device = await this.createDevice(userId, alias);
      this.currentDevice = device;

      // Step 2: Connect WebSocket
      this.connectWebSocket(device.sessionId);

      // Step 3: Get initial QR code
      await this.getQRCode(device.id);

      return device;
    } catch (error) {
      console.error("Setup failed:", error);
      throw error;
    }
  }

  async createDevice(userId, alias) {
    const response = await fetch("http://localhost:3000/api/whatsapp/devices", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Token": "test123",
      },
      body: JSON.stringify({ userId, alias }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error);
    }

    const data = await response.json();
    return data.device;
  }

  connectWebSocket(sessionId) {
    this.ws = new WebSocket("ws://localhost:3001?token=test123");

    this.ws.onopen = () => {
      this.ws.send(
        JSON.stringify({
          type: "subscribe",
          sessionId: sessionId,
        })
      );
    };

    this.ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      this.handleMessage(data);
    };
  }

  handleMessage(data) {
    switch (data.type) {
      case "qr":
        this.displayQR(data.qr);
        break;
      case "connection":
        this.updateStatus(data.status);
        break;
    }
  }

  displayQR(qrData) {
    const img = document.getElementById("qr-display");
    img.src = qrData;
    img.style.display = "block";
  }

  updateStatus(status) {
    const statusEl = document.getElementById("device-status");
    statusEl.textContent = status;

    if (status === "connected") {
      document.getElementById("qr-display").style.display = "none";
      document.getElementById("messaging-section").style.display = "block";
    }
  }
}
```

### Message Sending Implementation

```javascript
class MessageSender {
  constructor(deviceId) {
    this.deviceId = deviceId;
  }

  async sendMessage(phone, message) {
    try {
      const response = await fetch(
        `http://localhost:3000/api/whatsapp/devices/${this.deviceId}/send-message`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-API-Token": "test123",
          },
          body: JSON.stringify({
            phone: phone,
            message: message,
            type: "text",
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error);
      }

      const result = await response.json();
      return result;
    } catch (error) {
      console.error("Send failed:", error);
      throw error;
    }
  }
}
```

---

## ⚠️ Error Handling

### HTTP Status Codes

| Code | Meaning           | Common Causes                        |
| ---- | ----------------- | ------------------------------------ |
| 200  | Success           | Request completed successfully       |
| 201  | Created           | Resource created successfully        |
| 400  | Bad Request       | Invalid request data or device state |
| 401  | Unauthorized      | Invalid or missing API token         |
| 404  | Not Found         | Device or resource doesn't exist     |
| 429  | Too Many Requests | Rate limit exceeded                  |
| 500  | Server Error      | Internal server error                |

### Error Response Format

All errors follow this format:

```json
{
  "error": "Error description",
  "code": "ERROR_CODE", // Optional: Error code for programmatic handling
  "details": "Additional info" // Optional: More detailed error information
}
```

### Frontend Error Handling

```javascript
const handleApiError = async (response) => {
  if (!response.ok) {
    const error = await response.json();

    switch (response.status) {
      case 401:
        // Handle authentication error
        redirectToLogin();
        break;
      case 404:
        // Handle not found
        showNotFoundMessage();
        break;
      case 429:
        // Handle rate limit
        showRateLimitMessage();
        break;
      default:
        // Handle other errors
        showGenericError(error.error);
    }

    throw new Error(error.error);
  }

  return response.json();
};
```

---

## 🚀 Rate Limiting

**Limits:**

- Device creation: 10 per minute per IP
- Message sending: 30 per minute per device
- QR code requests: 60 per minute per device

**Rate Limit Headers:**

```
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 9
X-RateLimit-Reset: 1623456789
```

---

## 📝 Best Practices

### 1. Device Lifecycle Management

```javascript
// Always check device status before operations
const checkDeviceReady = async (deviceId) => {
  const device = await getDeviceDetails(deviceId);
  return device.status === "connected";
};
```

### 2. WebSocket Connection Management

```javascript
// Implement reconnection logic
const setupWebSocketWithReconnect = (sessionId) => {
  let reconnectAttempts = 0;
  const maxReconnects = 5;

  const connect = () => {
    const ws = new WebSocket("ws://localhost:3001?token=test123");

    ws.onclose = () => {
      if (reconnectAttempts < maxReconnects) {
        setTimeout(() => {
          reconnectAttempts++;
          connect();
        }, 1000 * reconnectAttempts);
      }
    };

    return ws;
  };

  return connect();
};
```

### 3. Error Recovery

```javascript
// Implement retry logic for transient errors
const retryApiCall = async (apiCall, maxRetries = 3) => {
  for (let i = 0; i < maxRetries; i++) {
    try {
      return await apiCall();
    } catch (error) {
      if (i === maxRetries - 1) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * (i + 1)));
    }
  }
};
```

---

## 🧪 Testing Examples

### API Testing with curl

```bash
# Create device
curl -X POST "http://localhost:3000/api/whatsapp/devices" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"userId":123,"alias":"My Device"}'

# Get QR code
curl -s "http://localhost:3000/api/whatsapp/devices/1/qr" \
  -H "X-API-Token: test123"

# Send message
curl -X POST "http://localhost:3000/api/whatsapp/devices/1/send-message" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"phone":"1234567890","message":"Hello World"}'
```

### Frontend Testing

```javascript
// Test complete flow
const testDeviceFlow = async () => {
  try {
    // Create device
    const device = await createDevice(123, "Test Device");
    console.log("Device created:", device);

    // Wait for QR scan (in real app, user scans QR)
    await waitForConnection(device.sessionId);

    // Send test message
    const result = await sendMessage(device.id, "1234567890", "Test message");
    console.log("Message sent:", result);
  } catch (error) {
    console.error("Test failed:", error);
  }
};
```

This reference provides everything a frontend developer needs to integrate with the WhatsApp API successfully!
