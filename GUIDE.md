# WhatsApp REST API Guide

## Overview

This project is a REST API server that provides WhatsApp functionality using the Baileys library. It supports multiple WhatsApp sessions, device management, messaging, and AI integration.

## Core Components

### 1. Session Management

Sessions represent WhatsApp connections and are identified by a structured ID:

```
user_{userId}_device_{alias}_{timestamp}
```

#### Session Lifecycle

1. **Creation** (`POST /sessions`)

   - Creates new WhatsApp session
   - Generates QR code for authentication
   - Flow:
     ```
     createSession()
     ├── Check existing device
     ├── Create session ID
     ├── Create device record
     ├── Initialize WhatsApp connection
     └── Setup event handlers
     ```

2. **Authentication** (QR Code Scanning)

   - Status transitions:
     ```
     pending -> connecting -> connected
     ```
   - QR code endpoint: `GET /sessions/{sessionId}/qr`

3. **Status Management**
   Available statuses:
   - `pending`: Initial state, waiting for QR scan
   - `connecting`: During connection establishment
   - `connected`: Successfully connected
   - `disconnected`: Connection lost
   - `disconnecting`: During graceful shutdown
   - `error`: Error occurred
   - `auth_failed`: Authentication failed
   - `logged_out`: User logged out

### 2. Device Management

Devices represent WhatsApp instances and store configuration:

#### Device Operations

1. **Logout** (`POST /devices/{deviceId}/logout`)

   ```
   logoutDevice()
   ├── Find device
   ├── Logout WhatsApp session
   └── Update status to "logged_out"
   ```

2. **Reload** (`POST /devices/{deviceId}/reload`)

   ```
   reloadDevice()
   ├── Find device
   ├── End current session
   ├── Restore from stored credentials
   └── Setup new connection
   ```

3. **Relogin** (`POST /sessions/{sessionId}/relogin`)
   ```
   reloginDevice()
   ├── Find device by sessionId
   ├── Clear session files
   ├── Generate new QR code
   └── Wait for scan
   ```

### 3. Messaging System

#### Message Types

- Text messages
- Media messages (image, video, audio)
- Documents
- Location
- Contacts
- Stickers

#### Message Flow

1. **Sending Messages** (`POST /sessions/{sessionId}/send`)

   ```
   sendMessage()
   ├── Validate session
   ├── Format recipient
   ├── Send via WhatsApp
   └── Save to database
   ```

2. **Receiving Messages**
   ```
   handleIncomingMessage()
   ├── Save message to database
   ├── Process with AI (if enabled)
   └── Send auto-reply (if configured)
   ```

### 4. AI Integration

#### Features

- Auto-reply
- Message processing
- Conversation memory
- Custom rules and triggers

#### Settings

- `aiEnabled`: Enable/disable AI features
- `aiAutoReply`: Automatic responses
- `aiBotName`: Custom bot name
- `aiRules`: Processing rules
- `aiTriggers`: Response triggers
- `maxTokens`: Token limit
- `temperature`: Response randomness

### 5. WebSocket Integration

Real-time updates for:

- Connection status
- QR code updates
- Message delivery
- Chat updates

#### Event Types

- `connection`: Status changes
- `qr`: New QR codes
- `message`: Message updates
- `chat`: Chat updates

### 6. Database Schema

#### Core Tables

1. **Device**

   - Primary configuration storage
   - Session management
   - AI settings
   - Webhook configuration

2. **Message**

   - Message history
   - Delivery status
   - Content types

3. **Chat**

   - Conversation tracking
   - Last message info
   - Unread counts

4. **Contact**

   - Contact information
   - Profile data

5. **Group**
   - Group information
   - Member management

### 7. API Endpoints

#### Session Management

- `POST /sessions`: Create new session
- `GET /sessions`: List all sessions
- `GET /sessions/{sessionId}`: Get session status
- `DELETE /sessions/{sessionId}`: Close session
- `GET /sessions/{sessionId}/qr`: Get QR code

#### Device Management

- `GET /users/{userId}/devices`: List user devices
- `GET /devices/{deviceId}`: Get device info
- `PUT /devices/{deviceId}`: Update device
- `POST /devices/{deviceId}/logout`: Logout device
- `POST /devices/{deviceId}/reload`: Reload device
- `POST /sessions/{sessionId}/relogin`: Relogin device
- `DELETE /devices/{deviceId}`: Delete device

#### Messaging

- `POST /sessions/{sessionId}/send`: Send message
- `GET /sessions/{sessionId}/messages/{remoteJid}`: Get chat messages
- `GET /sessions/{sessionId}/contacts`: Get contacts
- `GET /sessions/{sessionId}/chats`: Get chats
- `GET /sessions/{sessionId}/groups`: Get groups

#### Settings

- `GET /devices/{deviceId}/settings/ai`: Get AI settings
- `PUT /devices/{deviceId}/settings/ai`: Update AI settings
- `GET /devices/{deviceId}/settings/webhook`: Get webhook settings
- `PUT /devices/{deviceId}/settings/webhook`: Update webhook settings

### 8. Error Handling

#### Common Error States

1. Session Errors

   - Not found
   - Already closed
   - Authentication failed

2. Connection Errors

   - Timeout
   - Network issues
   - Server problems

3. Message Errors
   - Delivery failed
   - Invalid recipient
   - Content issues

#### Error Response Format

```json
{
  "error": "Error description",
  "details": "Additional error details",
  "status": "Current status (if applicable)"
}
```

### 9. Best Practices

1. **Session Management**

   - Always validate sessions before operations
   - Handle disconnections gracefully
   - Clean up resources properly

2. **Error Handling**

   - Use appropriate HTTP status codes
   - Provide detailed error messages
   - Log errors for debugging

3. **Security**

   - Validate API tokens
   - Secure webhook endpoints
   - Protect session credentials

4. **Performance**
   - Use WebSocket for real-time updates
   - Implement proper database indexing
   - Cache frequently accessed data

### 10. Development Setup

1. **Prerequisites**

   - Node.js
   - MySQL/MariaDB
   - WebSocket support

2. **Installation**

   ```bash
   npm install
   ```

3. **Configuration**

   - Set up database credentials
   - Configure API tokens
   - Set webhook URLs

4. **Running**
   ```bash
   npm start
   ```

### 11. Troubleshooting

1. **Connection Issues**

   - Check network connectivity
   - Verify WhatsApp server status
   - Review session logs

2. **Authentication Problems**

   - Ensure QR code is valid
   - Check session status
   - Verify credentials

3. **Message Delivery**
   - Confirm recipient format
   - Check connection status
   - Review message logs

### 12. Monitoring

1. **Session Health**

   - Connection status
   - Authentication state
   - Error rates

2. **Message Statistics**

   - Delivery success
   - Response times
   - Queue length

3. **System Resources**
   - Memory usage
   - CPU utilization
   - Database performance
