# WhatsApp API File Management & Bulk Messaging System Documentation

_Complete guide to the enhanced WhatsApp API system with file management, message logging, resending, and bulk messaging capabilities._

---

## 📋 Table of Contents

1. [Overview](#overview)
2. [File Management System](#file-management-system)
3. [Message Logging & Tracking](#message-logging--tracking)
4. [Message Resending](#message-resending)
5. [Bulk & Batch Messaging](#bulk--batch-messaging)
6. [API Reference](#api-reference)
7. [Frontend Interfaces](#frontend-interfaces)
8. [Database Schema](#database-schema)
9. [Configuration](#configuration)
10. [Troubleshooting](#troubleshooting)

---

## 🎯 Overview

This documentation covers the comprehensive WhatsApp API system that was enhanced with advanced file management, message tracking, and bulk messaging capabilities. The system transforms from basic single-message sending to a powerful communication platform.

### Key Features Implemented

- **📁 File Library System**: Upload, store, and reuse files across messages
- **📊 Message Logging**: Complete tracking of message status and delivery
- **🔄 Message Resending**: Retry failed messages or duplicate successful ones
- **📤 Bulk Messaging**: Send multiple files, mixed media, and batch broadcasts
- **🎭 Mixed Media**: Combine different file types in specific order
- **📡 Batch Broadcasting**: Send same content to multiple recipients

---

## 📁 File Management System

### Overview

The file management system allows users to upload files once and reuse them across multiple messages, improving efficiency and reducing bandwidth usage.

### File Storage Structure

```
uploads/
├── users/
│   └── {userId}/
│       ├── {timestamp}_{uuid}.{ext}
│       └── ...
└── temp/
    └── {temporary files}
```

### Supported File Types

- **Images**: JPEG, PNG, WebP (max 10MB)
- **Videos**: MP4, 3GP, MOV (max 100MB)
- **Documents**: PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, TXT (max 100MB)

### File Lifecycle

1. **Upload** → File stored with metadata
2. **Selection** → File chosen from library via modal
3. **Sending** → File referenced by ID, usage count incremented
4. **Expiration** → Files auto-expire after configured period
5. **Cleanup** → Expired files removed by cron job

### Key Endpoints

#### Upload File

```http
POST /api/whatsapp/files/upload
Content-Type: multipart/form-data

{
  "file": <file>,
  "userId": "test-user-123",
  "description": "Optional description"
}
```

#### Get User Files by Type

```http
GET /api/whatsapp/files/users/{userId}/{fileType}
```

#### File Preview

```http
GET /api/whatsapp/files/preview/{fileId}
```

#### Download File

```http
GET /api/whatsapp/files/download/{fileId}
```

---

## 📊 Message Logging & Tracking

### Overview

Complete message tracking system that logs all outgoing messages with status updates and detailed metadata.

### Message Status Flow

```
pending → sent → delivered → read
        ↓
      failed
```

### Tracked Information

- **Basic Info**: User ID, device ID, session ID, phone number
- **Content**: Message type, content (text/file references), captions
- **Status**: Pending, sent, delivered, read, failed
- **Timestamps**: Created, sent, delivered, read
- **WhatsApp Integration**: WhatsApp message ID for tracking
- **Error Handling**: Error messages for failed sends
- **Relationships**: Original message ID for resends

### Enhanced Message Model

```javascript
{
  id: 123,
  userId: "test-user-123",
  deviceId: 1,
  sessionId: "user_test-user-123_device_fahmi",
  phoneNumber: "+1234567890",
  messageType: "image|video|document|text|audio",
  content: {
    text: "Hello world",           // for text messages
    fileId: 456,                   // for file messages
    fileName: "image.jpg",
    caption: "Photo caption"
  },
  type: "outgoing|incoming",
  status: "pending|sent|delivered|read|failed",
  whatsappMessageId: "wamid.xxx",
  errorMessage: "Error details if failed",
  originalMessageId: 789,          // for resent messages
  sentAt: "2025-06-19T12:00:00Z",
  deliveredAt: "2025-06-19T12:00:05Z",
  readAt: "2025-06-19T12:00:10Z",
  timestamp: "2025-06-19T12:00:00Z",
  createdAt: "2025-06-19T12:00:00Z",
  updatedAt: "2025-06-19T12:00:00Z"
}
```

### Message Logging Endpoints

#### Get User Message Logs

```http
GET /api/whatsapp/users/{userId}/message-logs?page=1&limit=20&status=sent&messageType=image&phoneNumber=+1234567890&startDate=2025-06-01&endDate=2025-06-30
```

#### Get Message Status

```http
GET /api/whatsapp/messages/{messageId}/status
```

#### Get Sending Statistics

```http
GET /api/whatsapp/users/{userId}/sending-stats?period=7d
```

---

## 🔄 Message Resending

### Overview

Allows users to resend any message from their message logs, supporting all message types including files.

### Features

- **Smart Resending**: Automatically handles different message types
- **Cross-Device Support**: Can resend using different devices/sessions
- **File Retrieval**: Automatically retrieves stored files for media messages
- **Status Tracking**: Creates new message records with proper tracking
- **Error Handling**: Comprehensive error handling with detailed feedback

### Resend Process

1. **Find Original**: Retrieve original message by ID
2. **Validate Access**: Ensure user has permission to resend
3. **Check Device**: Verify target device is connected
4. **Retrieve Content**: Get file content for media messages
5. **Send Message**: Execute send based on message type
6. **Update Status**: Track new message status
7. **Update Usage**: Increment file usage counters

### Resend Endpoint

```http
POST /api/whatsapp/messages/{messageId}/resend
Content-Type: application/json

{
  "sessionId": "user_test-user-123_device_fahmi"  // Optional: use different device
}
```

### Response Format

```json
{
  "success": true,
  "message": "Message resent successfully",
  "originalMessageId": 123,
  "newMessageId": 456,
  "whatsappMessageId": "wamid.xxx",
  "messageType": "image",
  "recipient": "+1234567890",
  "sessionId": "user_test-user-123_device_fahmi"
}
```

---

## 📤 Bulk & Batch Messaging

### Overview

Advanced messaging capabilities for sending multiple files, mixed media types, and broadcasting to multiple recipients.

### 1. Bulk File Sending

Send multiple files of the same type to one recipient.

#### Endpoint

```http
POST /api/whatsapp/send/bulk
Content-Type: application/json

{
  "sessionId": "user_test-user-123_device_fahmi",
  "recipient": "+1234567890",
  "fileIds": [1, 2, 3, 4],
  "fileType": "image",
  "caption": "Here are your photos!",
  "delay": 1000
}
```

#### Features

- **Same Type Only**: Images, videos, or documents
- **Configurable Delay**: Prevent rate limiting
- **Individual Tracking**: Each file tracked separately
- **Batch Validation**: All files validated before sending
- **Progress Reporting**: Real-time status updates

### 2. Mixed Media Sending

Send different file types in a specific order to one recipient.

#### Endpoint

```http
POST /api/whatsapp/send/mixed
Content-Type: application/json

{
  "sessionId": "user_test-user-123_device_fahmi",
  "recipient": "+1234567890",
  "files": [
    {
      "fileId": 1,
      "fileType": "image",
      "caption": "Product photo"
    },
    {
      "fileId": 2,
      "fileType": "video",
      "caption": "Demo video"
    },
    {
      "fileId": 3,
      "fileType": "document"
    }
  ],
  "caption": "Default caption",
  "delay": 1000
}
```

#### Features

- **Mixed Types**: Combine images, videos, documents
- **Custom Order**: Files sent in specified sequence
- **Individual Captions**: Each file can have unique caption
- **Flexible Configuration**: Default caption with overrides

### 3. Batch Broadcasting

Send same files to multiple recipients.

#### Endpoint

```http
POST /api/whatsapp/send/batch
Content-Type: application/json

{
  "sessionId": "user_test-user-123_device_fahmi",
  "recipients": ["+1234567890", "+0987654321", "+1122334455"],
  "fileIds": [1, 2],
  "fileType": "image",
  "caption": "Broadcast message!",
  "delay": 2000
}
```

#### Features

- **Multiple Recipients**: Broadcast to subscriber lists
- **Same Content**: All recipients get identical files
- **Staggered Delivery**: Configurable delays between recipients
- **Comprehensive Tracking**: Per-recipient success/failure tracking

### Response Format (All Bulk Types)

```json
{
  "success": true,
  "message": "Bulk send completed: 8 sent, 1 failed",
  "totalFiles": 9,
  "totalRecipients": 3, // For batch only
  "totalMessages": 27, // For batch only
  "successCount": 8,
  "failureCount": 1,
  "results": [
    {
      "recipient": "+1234567890", // For batch only
      "results": [
        // For batch only
        {
          "fileId": 1,
          "fileName": "image1.jpg",
          "fileType": "image", // For mixed only
          "success": true,
          "messageId": 123,
          "whatsappMessageId": "wamid.xxx"
        },
        {
          "fileId": 2,
          "fileName": "image2.jpg",
          "success": false,
          "error": "File expired",
          "messageId": 124
        }
      ],
      "successCount": 1, // For batch only
      "failureCount": 1 // For batch only
    }
  ]
}
```

---

## 🛠 API Reference

### Authentication

All API endpoints require authentication via API token in the header:

```http
Authorization: Bearer your-api-token
```

### Base URL

```
http://localhost:3000/api/whatsapp
```

### File Management Endpoints

| Method | Endpoint                           | Description            |
| ------ | ---------------------------------- | ---------------------- |
| POST   | `/files/upload`                    | Upload new file        |
| GET    | `/files/users/{userId}/{fileType}` | Get user files by type |
| GET    | `/files/preview/{fileId}`          | Get file preview       |
| GET    | `/files/download/{fileId}`         | Download file          |
| DELETE | `/files/{fileId}`                  | Delete file            |

### Message Sending Endpoints

| Method | Endpoint         | Description                      |
| ------ | ---------------- | -------------------------------- |
| POST   | `/send`          | Send text message                |
| POST   | `/send/image`    | Send single image                |
| POST   | `/send/video`    | Send single video                |
| POST   | `/send/document` | Send single document             |
| POST   | `/send/bulk`     | Send multiple files (same type)  |
| POST   | `/send/mixed`    | Send mixed media types           |
| POST   | `/send/batch`    | Broadcast to multiple recipients |

### Message Management Endpoints

| Method | Endpoint                        | Description                     |
| ------ | ------------------------------- | ------------------------------- |
| GET    | `/users/{userId}/message-logs`  | Get message logs with filtering |
| GET    | `/messages/{messageId}/status`  | Get message status details      |
| GET    | `/users/{userId}/sending-stats` | Get sending statistics          |
| POST   | `/messages/{messageId}/resend`  | Resend existing message         |

### Device Management Endpoints

| Method | Endpoint                     | Description             |
| ------ | ---------------------------- | ----------------------- |
| POST   | `/devices`                   | Create new device       |
| GET    | `/users/{userId}/devices`    | List user devices       |
| GET    | `/devices/{deviceId}`        | Get device details      |
| POST   | `/devices/{deviceId}/login`  | Login device            |
| POST   | `/devices/{deviceId}/logout` | Logout device           |
| GET    | `/devices/{deviceId}/qr`     | Get QR code for pairing |

---

## 🖥 Frontend Interfaces

### 1. Main Interface (`/index.html`)

- **Device Management**: Create, login, logout devices
- **Message Sending**: Send text and file messages
- **File Selection**: Modal-based file library selection
- **Real-time Status**: WebSocket connection status

### 2. Message Logs Interface (`/message-logs.html`)

- **Message History**: Paginated message logs with filtering
- **Status Tracking**: Real-time message status updates
- **Resend Functionality**: One-click message resending
- **Statistics Dashboard**: Success rates and sending analytics
- **Advanced Filtering**: By status, type, phone number, date range

### 3. Bulk Sending Interface (`/bulk-sending.html`)

- **Tabbed Interface**: Bulk, Mixed Media, Batch modes
- **Visual File Selection**: Grid layout with thumbnails
- **Drag & Drop Ordering**: For mixed media sequences
- **Progress Tracking**: Real-time sending progress
- **Comprehensive Results**: Detailed success/failure breakdown

### 4. File Management Interface (`/file-management.html`)

- **File Upload**: Drag & drop file upload
- **File Library**: Visual file browser with metadata
- **Usage Analytics**: File usage statistics
- **Bulk Operations**: Delete multiple files
- **Search & Filter**: Find files by type, name, date

---

## 💾 Database Schema

### Enhanced Messages Table

```sql
CREATE TABLE Messages (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  userId VARCHAR(255) NOT NULL,
  deviceId BIGINT NOT NULL,
  sessionId VARCHAR(255) NOT NULL,
  phoneNumber VARCHAR(255) NOT NULL,
  messageType ENUM('text', 'image', 'video', 'document', 'audio') DEFAULT 'text',
  content TEXT NOT NULL,  -- JSON format
  type ENUM('incoming', 'outgoing') NOT NULL,
  status ENUM('pending', 'sent', 'delivered', 'read', 'failed') DEFAULT 'pending',
  whatsappMessageId VARCHAR(255),
  errorMessage TEXT,
  originalMessageId BIGINT,  -- For resent messages
  sentAt DATETIME,
  deliveredAt DATETIME,
  readAt DATETIME,
  timestamp DATETIME NOT NULL,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  -- Indexes for performance
  INDEX idx_userId (userId),
  INDEX idx_deviceId (deviceId),
  INDEX idx_sessionId (sessionId),
  INDEX idx_status (status),
  INDEX idx_type (type),
  INDEX idx_whatsappMessageId (whatsappMessageId),
  INDEX idx_originalMessageId (originalMessageId),
  INDEX idx_createdAt (createdAt),
  INDEX idx_timestamp (timestamp)
);
```

### StoredFiles Table

```sql
CREATE TABLE StoredFiles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  userId VARCHAR(255) NOT NULL,
  originalName VARCHAR(255) NOT NULL,
  filePath VARCHAR(500) NOT NULL,
  mimeType VARCHAR(100) NOT NULL,
  fileSize BIGINT NOT NULL,
  fileType ENUM('image', 'video', 'document', 'audio') NOT NULL,
  description TEXT,
  usageCount INT DEFAULT 0,
  expiresAt DATETIME,
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

  INDEX idx_userId (userId),
  INDEX idx_fileType (fileType),
  INDEX idx_expiresAt (expiresAt),
  INDEX idx_createdAt (createdAt)
);
```

---

## ⚙️ Configuration

### Environment Variables

```bash
# Database Configuration
DATABASE_URL=postgresql://user:password@localhost:5432/whatsapp_db
SAVE_MESSAGES=true

# File Storage Configuration
FILE_STORAGE_PATH=./uploads
MAX_FILE_SIZE_MB=100
FILE_EXPIRY_DAYS=30

# Server Configuration
PORT=3000
WEBSOCKET_PORT=3001
API_TOKEN=your-secure-api-token

# WhatsApp Configuration
MAX_QR_ATTEMPTS=3
QR_TIMEOUT_MINUTES=30
```

### File Storage Configuration

```javascript
// src/config/config.js
module.exports = {
  fileStorage: {
    basePath: process.env.FILE_STORAGE_PATH || "./uploads",
    maxFileSize: (process.env.MAX_FILE_SIZE_MB || 100) * 1024 * 1024,
    expiryDays: parseInt(process.env.FILE_EXPIRY_DAYS || "30"),
    allowedTypes: {
      image: ["image/jpeg", "image/png", "image/webp"],
      video: ["video/mp4", "video/3gpp", "video/quicktime"],
      document: [
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/plain",
      ],
    },
  },
};
```

---

## 🔧 Troubleshooting

### Common Issues

#### 1. File Upload Failures

**Problem**: Files fail to upload with size errors
**Solution**:

- Check `MAX_FILE_SIZE_MB` configuration
- Verify disk space availability
- Ensure upload directory permissions

#### 2. Message Status Not Updating

**Problem**: Messages stuck in "pending" status
**Solution**:

- Verify WhatsApp service connection
- Check device session status
- Review error logs for send failures

#### 3. File Preview Not Loading

**Problem**: File previews show broken images
**Solution**:

- Verify file exists in storage path
- Check file permissions
- Ensure correct MIME type detection

#### 4. Bulk Sending Timeouts

**Problem**: Bulk operations timeout or fail
**Solution**:

- Increase delay between messages
- Reduce batch size
- Check WhatsApp rate limiting

#### 5. Database Connection Issues

**Problem**: Database operations fail
**Solution**:

- Verify DATABASE_URL configuration
- Check database server status
- Run pending migrations

### Error Codes

| Code | Description           | Solution                 |
| ---- | --------------------- | ------------------------ |
| 400  | Bad Request           | Check request parameters |
| 401  | Unauthorized          | Verify API token         |
| 404  | Not Found             | Check resource existence |
| 410  | Gone                  | File expired, re-upload  |
| 413  | Payload Too Large     | Reduce file size         |
| 429  | Too Many Requests     | Implement rate limiting  |
| 500  | Internal Server Error | Check server logs        |

### Debugging Tips

1. **Enable Debug Logging**:

   ```bash
   DEBUG=whatsapp:* npm start
   ```

2. **Check File Permissions**:

   ```bash
   ls -la uploads/users/
   ```

3. **Monitor Database**:

   ```sql
   SELECT status, COUNT(*) FROM Messages GROUP BY status;
   ```

4. **Test WebSocket Connection**:
   ```javascript
   const ws = new WebSocket("ws://localhost:3001?token=test123");
   ```

---

## 📈 Performance Optimization

### File Storage

- **Cleanup Job**: Automatic removal of expired files
- **Compression**: Image optimization for web delivery
- **CDN Integration**: Serve files via CDN for better performance

### Database

- **Indexing**: Proper indexes on frequently queried columns
- **Partitioning**: Partition messages table by date
- **Archiving**: Move old messages to archive tables

### API

- **Rate Limiting**: Prevent API abuse
- **Caching**: Cache frequently accessed data
- **Pagination**: Limit response sizes

### WhatsApp Integration

- **Connection Pooling**: Reuse WhatsApp connections
- **Queue Management**: Queue messages for batch processing
- **Error Handling**: Graceful handling of WhatsApp errors

---

## 🚀 Future Enhancements

### Planned Features

1. **Message Templates**: Pre-defined message templates
2. **Scheduled Sending**: Schedule messages for future delivery
3. **Contact Management**: Advanced contact grouping and management
4. **Analytics Dashboard**: Comprehensive messaging analytics
5. **Webhook Integration**: Real-time message status webhooks
6. **Multi-language Support**: Internationalization support
7. **API Rate Limiting**: Advanced rate limiting and quotas
8. **File Compression**: Automatic file optimization
9. **Backup & Restore**: Data backup and restoration tools
10. **Advanced Filtering**: More sophisticated message filtering

### Integration Possibilities

- **CRM Systems**: Integrate with popular CRM platforms
- **E-commerce**: Product catalog sharing
- **Customer Support**: Ticketing system integration
- **Marketing Automation**: Campaign management tools
- **Business Intelligence**: Advanced analytics and reporting

---

## 📝 Changelog

### Version 2.0.0 (2025-06-19)

- ✅ **Added**: File library system with upload, storage, and reuse
- ✅ **Added**: Complete message logging and status tracking
- ✅ **Added**: Message resending functionality
- ✅ **Added**: Bulk file sending (same type to one recipient)
- ✅ **Added**: Mixed media sending (different types in order)
- ✅ **Added**: Batch broadcasting (same files to multiple recipients)
- ✅ **Added**: Frontend interfaces for all new features
- ✅ **Enhanced**: Database schema with message tracking
- ✅ **Enhanced**: Error handling and validation
- ✅ **Enhanced**: File management with expiration and cleanup

### Version 1.0.0 (Previous)

- ✅ **Basic**: Single message sending
- ✅ **Basic**: Device management
- ✅ **Basic**: File upload and send

---

## 📞 Support

For technical support or questions about this documentation:

1. **Check Logs**: Review application logs for error details
2. **Database Status**: Verify database connectivity and migrations
3. **File Permissions**: Ensure proper file system permissions
4. **Configuration**: Validate all environment variables
5. **Dependencies**: Check all npm packages are installed

### Log Locations

- **Application Logs**: Console output or log files
- **Database Logs**: PostgreSQL logs
- **File System**: Check upload directory permissions
- **WhatsApp Service**: Baileys library debug output

---

_This documentation covers the complete WhatsApp API file management and bulk messaging system implemented on June 19, 2025. The system provides enterprise-level messaging capabilities with comprehensive file management, message tracking, and bulk communication features._
