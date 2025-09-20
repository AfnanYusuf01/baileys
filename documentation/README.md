# WhatsApp API Documentation

Complete API documentation for integrating WhatsApp functionality into your Node.js projects.

## 📚 Documentation Structure

### Core API Modules

| Module                     | Description                                             | File                                                     |
| -------------------------- | ------------------------------------------------------- | -------------------------------------------------------- |
| **Device Management**      | Device creation, authentication, and session management | [device-management.md](./api/device-management.md)       |
| **Message Sending**        | Text, media, and bulk messaging APIs                    | [message-sending.md](./api/message-sending.md)           |
| **File Management**        | File upload, storage, and media handling                | [file-management.md](./api/file-management.md)           |
| **Contact & Chat**         | Contact sync, chat management, and group operations     | [contact-chat.md](./api/contact-chat.md)                 |
| **Warmer System**          | Cross-device conversation automation                    | [warmer-system.md](./api/warmer-system.md)               |
| **Analytics & Monitoring** | Message logs, statistics, and performance tracking      | [analytics-monitoring.md](./api/analytics-monitoring.md) |
| **Admin & Configuration**  | AI providers, business templates, and system settings   | [admin-configuration.md](./api/admin-configuration.md)   |
| **Business Templates**     | Pre-built message templates for different industries    | [business-templates.md](./api/business-templates.md)     |

### Integration Guides

| Guide                           | Description                                  | File                                                                   |
| ------------------------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| **Authentication Setup**        | API token configuration and user management  | [authentication.md](./api/authentication.md)                           |
| **Quick Start Guide**           | Get started in 5 minutes                     | [quick-start.md](./api/quick-start.md)                                 |
| **Integration Examples**        | Framework integrations and use case examples | [integration-examples.md](./api/integration-examples.md)               |
| **Complete Endpoint Reference** | Comprehensive list of all API endpoints      | [complete-endpoint-reference.md](./api/complete-endpoint-reference.md) |

## 🚀 Quick Integration Example

```javascript
// Example: Send a message from your Node.js project
const axios = require("axios");

const config = {
  baseURL: "http://your-whatsapp-api.com/api/whatsapp",
  headers: {
    "X-API-TOKEN": process.env.WHATSAPP_API_TOKEN,
    "Content-Type": "application/json",
  },
};

async function sendMessage(userId, deviceId, phoneNumber, message) {
  try {
    const response = await axios.post(
      "/send",
      {
        sessionId: `user_${userId}_device_${deviceId}`,
        phoneNumber: phoneNumber,
        message: message,
      },
      config
    );

    return response.data;
  } catch (error) {
    console.error(
      "Message sending failed:",
      error.response?.data || error.message
    );
    throw error;
  }
}

// Usage
await sendMessage("user123", "device1", "+1234567890", "Hello from my app!");
```

## 🔧 Environment Configuration

```bash
# Required environment variables
WHATSAPP_API_TOKEN=your_api_token_here
WHATSAPP_API_BASE_URL=http://localhost:3000/api/whatsapp
USER_ID=your_authenticated_user_id

# Optional configurations
WHATSAPP_WEBHOOK_URL=https://your-app.com/webhooks/whatsapp
WHATSAPP_FILE_STORAGE_PATH=./uploads
WHATSAPP_MAX_FILE_SIZE_MB=100
```

## 📋 API Overview

### Base URLs

- **Main API**: `http://localhost:3000/api/whatsapp`
- **Warmer API**: `http://localhost:3000/api/warmer`
- **Admin API**: `http://localhost:3000/api/admin`
- **Files API**: `http://localhost:3000/api/whatsapp/files`

### Authentication

- **API Token**: Required for most endpoints via `X-API-TOKEN` header
- **User ID**: Passed as query parameter or in request body
- **Device Auth**: Some endpoints use device-specific API keys

### Response Format

```json
{
  "success": true,
  "data": {
    /* response data */
  },
  "message": "Operation completed successfully",
  "pagination": {
    /* pagination info if applicable */
  }
}
```

### Error Format

```json
{
  "success": false,
  "error": "Error description",
  "code": "ERROR_CODE",
  "details": {
    /* additional error details */
  }
}
```

## 🔗 Integration Patterns

### 1. Service Class Pattern

```javascript
class WhatsAppService {
  constructor(apiToken, baseURL, userId) {
    this.client = axios.create({
      baseURL,
      headers: { "X-API-TOKEN": apiToken },
    });
    this.userId = userId;
  }

  async sendMessage(deviceId, phoneNumber, message) {
    return this.client.post("/send", {
      sessionId: `user_${this.userId}_device_${deviceId}`,
      phoneNumber,
      message,
    });
  }
}
```

### 2. Middleware Pattern

```javascript
// Express middleware for WhatsApp integration
function whatsappMiddleware(req, res, next) {
  req.whatsapp = new WhatsAppService(
    process.env.WHATSAPP_API_TOKEN,
    process.env.WHATSAPP_API_BASE_URL,
    req.user.id
  );
  next();
}

// Usage in routes
app.use("/api", authenticateUser, whatsappMiddleware);
app.post("/api/send-message", async (req, res) => {
  const result = await req.whatsapp.sendMessage(
    req.body.deviceId,
    req.body.phoneNumber,
    req.body.message
  );
  res.json(result.data);
});
```

### 3. Event-Driven Pattern

```javascript
// WebSocket integration for real-time updates
const WebSocket = require("ws");

class WhatsAppEventHandler {
  constructor(wsUrl, apiToken) {
    this.ws = new WebSocket(`${wsUrl}?token=${apiToken}`);
    this.setupEventHandlers();
  }

  setupEventHandlers() {
    this.ws.on("message", (data) => {
      const event = JSON.parse(data);
      this.handleEvent(event);
    });
  }

  handleEvent(event) {
    switch (event.type) {
      case "qr_code":
        this.onQRCode(event.data);
        break;
      case "device_connected":
        this.onDeviceConnected(event.data);
        break;
      case "message_received":
        this.onMessageReceived(event.data);
        break;
    }
  }
}
```

## 📊 Feature Matrix

| Feature           | Endpoint | Authentication | User Context | Real-time |
| ----------------- | -------- | -------------- | ------------ | --------- |
| Send Message      | ✅       | API Token      | User ID      | ❌        |
| Device Management | ✅       | API Token      | User ID      | WebSocket |
| File Upload       | ✅       | API Token      | User ID      | ❌        |
| Warmer Campaigns  | ✅       | None           | User ID      | ❌        |
| Analytics         | ✅       | API Token      | User ID      | ❌        |
| Admin Functions   | ✅       | API Token      | Admin Only   | ❌        |

## 🎯 Use Cases

### 1. Customer Support System

```javascript
// Integrate WhatsApp into your support system
async function sendSupportMessage(ticketId, customerPhone, message) {
  const supportDevice = await getSupportDevice();
  return await whatsapp.sendMessage(supportDevice.id, customerPhone, message);
}
```

### 2. Marketing Automation

```javascript
// Bulk messaging for marketing campaigns
async function sendMarketingCampaign(contacts, template) {
  const results = await whatsapp.sendBatchMessages(
    contacts.map((contact) => ({
      phoneNumber: contact.phone,
      message: template.replace("{name}", contact.name),
    }))
  );
  return results;
}
```

### 3. Business Process Integration

```javascript
// Trigger WhatsApp notifications from business events
async function onOrderCreated(order) {
  await whatsapp.sendMessage(
    "business_device",
    order.customer.phone,
    `Order #${order.id} confirmed! We'll update you on delivery status.`
  );
}
```

## 🔍 Next Steps

1. **Start with [Quick Start Guide](./api/quick-start.md)** for immediate setup
2. **Review [Authentication](./api/authentication.md)** for security setup
3. **Explore [Device Management](./api/device-management.md)** for device setup
4. **Check [Message Sending](./api/message-sending.md)** for core functionality
5. **Implement [Error Handling](./api/error-handling.md)** for production readiness

## 📞 Support

- **Technical Issues**: Check troubleshooting guides in each module
- **Integration Help**: Review integration patterns above
- **Performance**: See [Rate Limiting](./api/rate-limiting.md) guide
- **Security**: Follow [Authentication](./api/authentication.md) best practices

---

_This documentation is designed for developers integrating WhatsApp functionality into their Node.js applications. All examples assume you have an authenticated user context and proper API token configuration._
