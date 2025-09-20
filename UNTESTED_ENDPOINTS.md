# Untested Endpoints Analysis

## ✅ **Tested & Working Endpoints**

Based on our previous testing sessions:

| Method | Endpoint                                      | Status    | Notes                                     |
| ------ | --------------------------------------------- | --------- | ----------------------------------------- |
| POST   | `/api/whatsapp/devices`                       | ✅ Tested | Create device - Working                   |
| GET    | `/api/whatsapp/users/{userId}/devices`        | ✅ Tested | Get user devices - Working                |
| GET    | `/api/whatsapp/devices/{deviceId}`            | ✅ Tested | Get device details - Working              |
| GET    | `/api/whatsapp/devices/{deviceId}/qr`         | ✅ Tested | Get QR code - Working                     |
| POST   | `/api/whatsapp/devices/{deviceId}/connect`    | ✅ Tested | Connect device - Working                  |
| POST   | `/api/whatsapp/devices/{deviceId}/disconnect` | ✅ Tested | Disconnect device - Working (after fixes) |
| POST   | `/api/whatsapp/devices/{deviceId}/relogin`    | ✅ Tested | Relogin device - Working (after fixes)    |
| DELETE | `/api/whatsapp/devices/{deviceId}`            | ✅ Tested | Delete device - Working                   |

## ❌ **UNTESTED Endpoints**

The following endpoints need testing:

### **1. Device Management - Update Device**

```bash
# Test updating device metadata
curl -X PUT "http://localhost:3000/api/whatsapp/devices/1" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"alias":"Updated Device Name","description":"Updated description"}'
```

### **2. Messaging Endpoints**

#### **Legacy Send Message (might be different from the one we tested)**

```bash
# Test legacy send message
curl -X POST "http://localhost:3000/api/whatsapp/send" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"deviceId":1,"phone":"1234567890","message":"Test message via legacy endpoint"}'
```

#### **Send Image**

```bash
# Test send image endpoint
curl -X POST "http://localhost:3000/api/whatsapp/send/image" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"deviceId":1,"phone":"1234567890","imageUrl":"https://example.com/image.jpg","caption":"Test image"}'
```

#### **Send Video**

```bash
# Test send video endpoint
curl -X POST "http://localhost:3000/api/whatsapp/send/video" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"deviceId":1,"phone":"1234567890","videoUrl":"https://example.com/video.mp4","caption":"Test video"}'
```

#### **Send Document**

```bash
# Test send document endpoint
curl -X POST "http://localhost:3000/api/whatsapp/send/document" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"deviceId":1,"phone":"1234567890","documentUrl":"https://example.com/document.pdf","filename":"test.pdf"}'
```

### **3. Message Retrieval Endpoints**

#### **Get All Messages**

```bash
# Test get all messages
curl -s "http://localhost:3000/api/whatsapp/messages" \
  -H "X-API-Token: test123"
```

#### **Get User Messages**

```bash
# Test get user messages
curl -s "http://localhost:3000/api/whatsapp/users/123/messages" \
  -H "X-API-Token: test123"
```

#### **Get Device Messages for Specific Contact**

```bash
# Test get messages between device and specific contact
curl -s "http://localhost:3000/api/whatsapp/devices/1/messages/1234567890@s.whatsapp.net" \
  -H "X-API-Token: test123"
```

### **4. Contact Management Endpoints**

#### **Get Device Contacts**

```bash
# Test get device contacts
curl -s "http://localhost:3000/api/whatsapp/devices/1/contacts" \
  -H "X-API-Token: test123"
```

#### **Get Device Chats**

```bash
# Test get device chats
curl -s "http://localhost:3000/api/whatsapp/devices/1/chats" \
  -H "X-API-Token: test123"
```

#### **Get Device Groups**

```bash
# Test get device groups
curl -s "http://localhost:3000/api/whatsapp/devices/1/groups" \
  -H "X-API-Token: test123"
```

#### **Get User Contacts**

```bash
# Test get user contacts across all devices
curl -s "http://localhost:3000/api/whatsapp/users/123/contacts" \
  -H "X-API-Token: test123"
```

### **5. AI Settings Endpoints**

#### **Get AI Settings**

```bash
# Test get AI settings for device
curl -s "http://localhost:3000/api/whatsapp/devices/1/settings/ai" \
  -H "X-API-Token: test123"
```

#### **Update AI Settings**

```bash
# Test update AI settings
curl -X PUT "http://localhost:3000/api/whatsapp/devices/1/settings/ai" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{
    "aiEnabled": true,
    "aiAutoReply": false,
    "aiBotName": "Assistant",
    "aiMaxTokens": 500,
    "aiTemperature": 0.7
  }'
```

### **6. Webhook Settings Endpoints**

#### **Get Webhook Settings**

```bash
# Test get webhook settings
curl -s "http://localhost:3000/api/whatsapp/devices/1/settings/webhook" \
  -H "X-API-Token: test123"
```

#### **Update Webhook Settings**

```bash
# Test update webhook settings
curl -X PUT "http://localhost:3000/api/whatsapp/devices/1/settings/webhook" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{
    "webhookEnabled": true,
    "webhookUrl": "https://example.com/webhook",
    "webhookEvents": ["message", "connection", "qr"]
  }'
```

### **7. Session Management Endpoints**

#### **Get All Sessions**

```bash
# Test get all active sessions
curl -s "http://localhost:3000/api/whatsapp/sessions" \
  -H "X-API-Token: test123"
```

#### **Cancel Session by Session ID**

```bash
# Test cancel session (alternative to disconnect)
curl -X POST "http://localhost:3000/api/whatsapp/sessions/user_123_device_test_device3/cancel" \
  -H "X-API-Token: test123"
```

### **8. Device API Key Endpoint**

#### **Send Message via Device API Key**

```bash
# Test send message using device's individual API key (no global API token needed)
# First get device details to find the API key:
curl -s "http://localhost:3000/api/whatsapp/devices/1" \
  -H "X-API-Token: test123" | jq '.device.apiKey'

# Then use that API key:
curl -X POST "http://localhost:3000/api/whatsapp/device/send" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: {device_api_key_from_above}" \
  -d '{"phone":"1234567890","message":"Test via device API key"}'
```

## 📋 **Testing Priority Order**

### **High Priority (Core Features)**

1. **Update Device** - Basic CRUD completion
2. **Send Image/Video/Document** - Core messaging features
3. **AI Settings** - Major feature testing
4. **Webhook Settings** - Integration feature testing

### **Medium Priority (Data Retrieval)**

5. **Message Retrieval endpoints** - Data access features
6. **Contact Management** - Contact/chat features
7. **Session Management** - Administrative features

### **Low Priority (Alternative Methods)**

8. **Legacy Send Message** - Alternative to tested endpoint
9. **Device API Key endpoint** - Alternative authentication

## 🧪 **Testing Script**

You can run all these tests systematically. First, make sure you have a device created:

```bash
# 1. Create a test device first
DEVICE_RESPONSE=$(curl -s -X POST "http://localhost:3000/api/whatsapp/devices" \
  -H "Content-Type: application/json" \
  -H "X-API-Token: test123" \
  -d '{"userId":123,"alias":"test_device_for_endpoints"}')

DEVICE_ID=$(echo $DEVICE_RESPONSE | jq -r '.device.id')
echo "Created device with ID: $DEVICE_ID"

# 2. Then run the tests above, replacing {deviceId} with $DEVICE_ID
```

## ⚠️ **Testing Notes**

- Some endpoints may require a **connected device** to work properly
- **Contact/Chat endpoints** will only return data if the device has been connected and has actual WhatsApp data
- **AI/Webhook settings** may have default values even on new devices
- **Message sending** endpoints need a real phone number to test properly (can use test numbers)
- **File upload endpoints** (image/video/document) may need actual file URLs or different request format

Would you like me to start testing these systematically?
