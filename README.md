# WhatsApp REST API Documentation

A powerful WhatsApp REST API server using Baileys library with MySQL database integration and AI capabilities.

## Authentication

All API endpoints are protected with an API token. Include the token in the request header:

```
Authorization: Bearer your-api-token
```

## Base URL

```
http://your-domain.com/api/whatsapp
```

## Endpoints

### Device Management

#### Create New Device

```bash
# Request
curl -X POST http://your-domain.com/api/whatsapp/devices \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "alias": "primary_phone",
    "phoneNumber": "+1234567890"
  }'

# Response
{
  "message": "Device creation and session initialization started",
  "device": {
    "id": 1,
    "userId": "user123",
    "alias": "primary_phone",
    "phoneNumber": "+1234567890",
    "status": "pending",
    "sessionId": "user_user123_device_primary_phone_1234567890"
  },
  "qr": "data:image/png;base64,..." // QR code for initial pairing
}
```

#### Get User's Devices

```bash
curl -X GET http://your-domain.com/api/whatsapp/users/123/devices \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "devices": [
    {
      "id": 1,
      "userId": "123",
      "alias": "primary_phone",
      "status": "connected",
      "isConnected": true,
      "aiEnabled": true,
      "aiAutoReply": false
    }
  ]
}
```

#### Get Device Details

```bash
curl -X GET http://your-domain.com/api/whatsapp/devices/1 \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "device": {
    "id": 1,
    "userId": "123",
    "alias": "primary_phone",
    "status": "connected",
    "isConnected": true,
    "qr": null,
    "aiEnabled": true,
    "aiAutoReply": false
  }
}
```

#### Update Device

```bash
curl -X PUT http://your-domain.com/api/whatsapp/devices/1 \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "alias": "work_phone",
    "phoneNumber": "+1234567890",
    "description": "Work WhatsApp account"
  }'

# Response
{
  "device": {
    "id": 1,
    "alias": "work_phone",
    "phoneNumber": "+1234567890",
    "description": "Work WhatsApp account"
  }
}
```

### Device Connection Management

#### Connect/Reconnect Device

```bash
curl -X POST http://your-domain.com/api/whatsapp/devices/1/connect \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "message": "Device connection initiated",
  "qr": "data:image/png;base64,...", // Only if needs pairing
  "device": {
    "id": 1,
    "status": "connecting"
  }
}
```

#### Disconnect Device

```bash
curl -X POST http://your-domain.com/api/whatsapp/devices/1/disconnect \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "message": "Device disconnected successfully",
  "device": {
    "id": 1,
    "status": "disconnected"
  }
}
```

#### Get QR Code

```bash
curl -X GET http://your-domain.com/api/whatsapp/devices/1/qr \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "status": "pending",
  "qr": "data:image/png;base64,...",
  "device": {
    "id": 1,
    "status": "connecting"
  }
}
```

### Messaging

#### Send Message

```bash
curl -X POST http://your-domain.com/api/whatsapp/devices/1/messages \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "recipient": "1234567890",
    "message": "Hello, World!"
  }'

# Response
{
  "message": "Message sent successfully"
}
```

#### Get Messages

```bash
curl -X GET "http://your-domain.com/api/whatsapp/devices/1/messages/1234567890@s.whatsapp.net?limit=50" \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "messages": [
    {
      "messageId": "123",
      "type": "incoming",
      "content": { "text": "Hello" },
      "timestamp": "2024-01-01T00:00:00.000Z"
    }
  ]
}
```

### Contacts & Groups

#### Get Contacts

```bash
curl -X GET http://your-domain.com/api/whatsapp/devices/1/contacts \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "contacts": [
    {
      "jid": "1234567890@s.whatsapp.net",
      "contactName": "John Doe",
      "whatsappName": "John",
      "phoneNumber": "+1234567890"
    }
  ]
}
```

#### Get Chats

```bash
curl -X GET http://your-domain.com/api/whatsapp/devices/1/chats \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "chats": [
    {
      "jid": "1234567890@s.whatsapp.net",
      "contactName": "John Doe",
      "whatsappName": "John",
      "type": false // false for individual chat
    }
  ]
}
```

#### Get Groups

```bash
curl -X GET http://your-domain.com/api/whatsapp/devices/1/groups \
  -H "Authorization: Bearer your-api-token"

# Response
{
  "groups": [
    {
      "jid": "123456789-123456@g.us",
      "whatsappName": "Family Group",
      "type": true, // true for group
      "members": [
        {
          "jid": "1234567890@s.whatsapp.net",
          "contactName": "John Doe",
          "whatsappName": "John"
        }
      ]
    }
  ]
}
```

### Device Settings

#### Get/Update AI Settings

```bash
# Get AI Settings
curl -X GET http://your-domain.com/api/whatsapp/devices/1/settings/ai \
  -H "Authorization: Bearer your-api-token"

# Update AI Settings
curl -X PUT http://your-domain.com/api/whatsapp/devices/1/settings/ai \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "enabled": true,
    "autoReply": true,
    "botName": "CustomBot",
    "rules": ["Be friendly", "Be helpful"],
    "replyTriggers": ["@bot", "hey bot"],
    "maxTokens": 1000,
    "temperature": 0.8,
    "conversationMemoryEnabled": true,
    "maxHistoryLength": 50,
    "conversationExpiryDays": 7
  }'
```

#### Get/Update Webhook Settings

```bash
# Get Webhook Settings
curl -X GET http://your-domain.com/api/whatsapp/devices/1/settings/webhook \
  -H "Authorization: Bearer your-api-token"

# Update Webhook Settings
curl -X PUT http://your-domain.com/api/whatsapp/devices/1/settings/webhook \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "enabled": true,
    "url": "https://your-webhook.com/endpoint",
    "events": ["message", "connection", "qr"]
  }'
```

## Error Responses

The API uses standard HTTP status codes and returns errors in this format:

```json
{
  "error": "Error description"
}
```

Common status codes:

- 400: Bad Request (invalid input)
- 401: Unauthorized (invalid API token)
- 404: Not Found (device/resource not found)
- 500: Internal Server Error

## WebSocket Events

Connect to the WebSocket server to receive real-time updates:

```
ws://your-domain.com:3001?token=your-api-token
```

Subscribe to device events:

```json
{
  "type": "subscribe",
  "deviceId": "1"
}
```

Event types:

- `connection`: Device connection status updates
- `qr`: New QR code available
- `message`: New message received
- `status`: Message status updates (sent, delivered, read)

## Laravel Integration Example

Here's a complete example of how to integrate with Laravel:

```php
<?php

namespace App\Http\Controllers;

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use WebSocket\Client;

class WhatsAppController extends Controller
{
    private $baseUrl;
    private $apiToken;
    private $wsEndpoint;

    public function __construct()
    {
        $this->baseUrl = env('WHATSAPP_API_URL', 'http://localhost:3000/api/whatsapp');
        $this->apiToken = env('WHATSAPP_API_TOKEN');
        $this->wsEndpoint = env('WHATSAPP_WS_ENDPOINT', 'ws://localhost:3001');
    }

    public function createSession(Request $request)
    {
        $response = Http::withToken($this->apiToken)
            ->post($this->baseUrl . '/sessions', [
                'userId' => $request->userId,
                'alias' => $request->alias,
                'phoneNumber' => $request->phoneNumber
            ]);

        if ($response->successful()) {
            $data = $response->json();
            return view('whatsapp.qr', [
                'sessionId' => $data['sessionId'],
                'wsEndpoint' => $data['wsEndpoint']
            ]);
        }

        return response()->json(['error' => 'Failed to create session'], 500);
    }

    public function listenQR(Request $request)
    {
        $client = new Client($this->wsEndpoint . "?token=" . $this->apiToken);

        try {
            // Subscribe to session
            $client->send(json_encode([
                'type' => 'subscribe',
                'sessionId' => $request->sessionId
            ]));

            // Listen for events
            while (true) {
                $message = json_decode($client->receive(), true);

                switch ($message['type']) {
                    case 'qr':
                        return response()->json(['qr' => $message['qr']]);
                    case 'connection':
                        if ($message['status'] === 'connected') {
                            return response()->json(['status' => 'connected']);
                        }
                        break;
                }
            }
        } catch (\Exception $e) {
            return response()->json(['error' => $e->getMessage()], 500);
        }
    }

    public function sendMessage(Request $request)
    {
        $response = Http::withToken($this->apiToken)
            ->post($this->baseUrl . "/sessions/{$request->sessionId}/send", [
                'recipient' => $request->recipient,
                'message' => $request->message
            ]);

        return $response->json();
    }
}
```

QR Code View (`resources/views/whatsapp/qr.blade.php`):

```php
<!DOCTYPE html>
<html>
<head>
    <title>WhatsApp QR Code</title>
    <script src="https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.min.js"></script>
</head>
<body>
    <div id="qrcode"></div>

    <script>
        const ws = new WebSocket("{{ $wsEndpoint }}");

        ws.onopen = () => {
            ws.send(JSON.stringify({
                type: 'subscribe',
                sessionId: '{{ $sessionId }}'
            }));
        };

        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);

            if (data.type === 'qr') {
                const qr = qrcode(0, 'L');
                qr.addData(data.qr);
                qr.make();
                document.getElementById('qrcode').innerHTML = qr.createImgTag();
            } else if (data.type === 'connection' && data.status === 'connected') {
                document.getElementById('qrcode').innerHTML = '<h2>Connected!</h2>';
            }
        };
    </script>
</body>
</html>
```

## Environment Variables

Add these to your Laravel `.env` file:

```
WHATSAPP_API_URL=http://localhost:3000/api/whatsapp
WHATSAPP_API_TOKEN=your-api-token
WHATSAPP_WS_ENDPOINT=ws://localhost:3001
```

## Development Features

### QR Code Viewer

When running in development mode (`NODE_ENV=development`), you can access a visual QR code viewer at:

```
http://your-server/api/whatsapp/qr/{sessionId}
```

This endpoint provides a user-friendly interface for:

- Displaying the QR code
- Showing connection status
- Real-time updates via WebSocket

To use this feature:

1. Set environment variable:

```bash
export NODE_ENV=development
```

2. Create a new session using the API

3. Visit the QR code URL:

```
http://localhost:3000/api/whatsapp/qr/your_session_id
```

4. Scan the QR code with WhatsApp mobile app

The page will automatically update to show:

- QR code when available
- "Connected" status when successful
- "Disconnected" status if connection is lost

Note: This feature is only available in development mode for security reasons.
