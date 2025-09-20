# WhatsApp Cross-Device Warmer System - Complete Documentation

_Complete guide to the automated cross-device conversation system for WhatsApp business account warming_

---

## 📋 Table of Contents

1. [Overview](#overview)
2. [System Architecture](#system-architecture)
3. [Getting Started](#getting-started)
4. [API Reference](#api-reference)
5. [Configuration Guide](#configuration-guide)
6. [Template System](#template-system)
7. [Campaign Management](#campaign-management)
8. [Analytics & Monitoring](#analytics--monitoring)
9. [Testing Interface](#testing-interface)
10. [Troubleshooting](#troubleshooting)
11. [Best Practices](#best-practices)
12. [Security Considerations](#security-considerations)

---

## Overview

### What is the Warmer System?

The WhatsApp Warmer System is an automated cross-device conversation engine that simulates natural conversations between multiple WhatsApp business accounts to maintain account activity and warmth. This helps prevent account restrictions and maintains healthy engagement patterns.

### Key Features

- 🔄 **Cross-Device Conversations**: Multiple devices talk to each other automatically
- 📝 **Editable Templates**: Customizable conversation flows with variables
- ⏰ **Smart Scheduling**: Progressive daily message targets with intelligent timing
- 🎲 **Natural Patterns**: Randomized conversation selection and realistic delays
- 📊 **Comprehensive Analytics**: Track campaign performance and message statistics
- 🎛️ **Campaign Management**: Full control over warmer campaigns (start, pause, resume, stop)
- 🌐 **Web Interface**: User-friendly testing and management interface

### Business Benefits

- **Account Warming**: Keeps WhatsApp business accounts active and engaged
- **Risk Mitigation**: Prevents account restrictions due to inactivity
- **Scalable Operations**: Manage multiple campaigns across different account sets
- **Natural Behavior**: Realistic conversation patterns prevent detection
- **Performance Tracking**: Monitor effectiveness with detailed analytics

---

## System Architecture

### Core Components

```
┌─────────────────────────────────────────────────────────────┐
│                    WhatsApp Warmer System                   │
├─────────────────────────────────────────────────────────────┤
│  HTTP API Server (Port 3000)                               │
│  ├── Warmer API (/api/warmer/*)                            │
│  ├── Device Management                                      │
│  ├── Campaign Controls                                      │
│  └── Analytics Endpoints                                    │
├─────────────────────────────────────────────────────────────┤
│  Background Services                                        │
│  ├── Warmer Service (Cron Jobs)                           │
│  ├── WhatsApp Service Integration                          │
│  └── Campaign Execution Engine                             │
├─────────────────────────────────────────────────────────────┤
│  Database Layer                                             │
│  ├── warmer_campaigns                                       │
│  ├── warmer_conversation_templates                         │
│  └── warmer_conversation_logs                              │
└─────────────────────────────────────────────────────────────┘
```

### Database Models

#### WarmerCampaign

```sql
CREATE TABLE warmer_campaigns (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    userId VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status ENUM('active', 'paused', 'stopped', 'completed') DEFAULT 'active',
    selectedDevices TEXT NOT NULL, -- JSON array of sessionIds
    dailyMessageSettings TEXT NOT NULL, -- JSON configuration
    timingSettings TEXT NOT NULL, -- JSON configuration
    totalMessagesSent INT DEFAULT 0,
    totalConversations INT DEFAULT 0,
    lastActivityAt DATETIME,
    startedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    completedAt DATETIME,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);
```

#### WarmerConversationTemplate

```sql
CREATE TABLE warmer_conversation_templates (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    campaignId BIGINT NOT NULL,
    name VARCHAR(255) NOT NULL,
    category ENUM('greeting', 'casual_chat', 'business_talk', 'follow_up',
                  'question_answer', 'sharing_update', 'planning', 'random')
                  DEFAULT 'casual_chat',
    conversationFlow TEXT NOT NULL, -- JSON array of conversation steps
    variables TEXT, -- JSON object of replaceable variables
    settings TEXT NOT NULL, -- JSON configuration
    isActive BOOLEAN DEFAULT TRUE,
    usageCount INT DEFAULT 0,
    lastUsedAt DATETIME,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (campaignId) REFERENCES warmer_campaigns(id) ON DELETE CASCADE
);
```

#### WarmerConversationLog

```sql
CREATE TABLE warmer_conversation_logs (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    campaignId BIGINT NOT NULL,
    templateId BIGINT,
    conversationId VARCHAR(255) NOT NULL,
    senderSessionId VARCHAR(255) NOT NULL,
    receiverSessionId VARCHAR(255) NOT NULL,
    messageContent TEXT NOT NULL,
    messageType ENUM('text', 'image', 'video', 'audio', 'document') DEFAULT 'text',
    sequenceNumber INT NOT NULL,
    status ENUM('pending', 'sent', 'delivered', 'read', 'failed') DEFAULT 'pending',
    deliveredAt DATETIME,
    readAt DATETIME,
    errorMessage TEXT,
    metadata TEXT, -- JSON object for additional data
    sentAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (campaignId) REFERENCES warmer_campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (templateId) REFERENCES warmer_conversation_templates(id) ON DELETE SET NULL
);
```

### Service Integration

The Warmer Service integrates seamlessly with existing WhatsApp infrastructure:

- **WhatsApp Service**: Uses existing device connections for message sending
- **Device Management**: Leverages current device authentication system
- **File Storage**: Can utilize stored files for media messages
- **WebSocket**: Real-time updates for campaign status changes

---

## Getting Started

### Prerequisites

1. **Running WhatsApp API Server**: Main server must be operational
2. **Connected Devices**: Minimum 3 WhatsApp devices per campaign
3. **Database Access**: PostgreSQL or MySQL with warmer tables
4. **Node.js Dependencies**: All packages installed via npm

### Installation Steps

#### 1. Database Setup

```bash
# Tables are auto-created when server starts
# No manual migration needed
npm start
```

#### 2. Verify Service Status

```bash
# Check server logs for warmer initialization
[WARMER] Initializing Warmer Service...
[WARMER] Loaded 0 active campaigns
[WARMER] Cron job scheduled to run every 15 minutes
[WARMER] Warmer Service initialized successfully
```

#### 3. Access Testing Interface

```
http://localhost:3000/warmer-testing.html
```

### Quick Start Example

#### 1. Create Your First Campaign

```bash
curl -X POST "http://localhost:3000/api/warmer/campaigns?userId=your-user-id" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Business Account Warmer",
    "description": "Cross-device warming for main business accounts",
    "selectedDevices": ["device_1", "device_2", "device_3"],
    "dailyMessageSettings": {
      "day1_7": {"min": 3, "max": 5},
      "day8_14": {"min": 5, "max": 8},
      "day15_21": {"min": 8, "max": 12},
      "day22_plus": {"min": 10, "max": 15}
    },
    "timingSettings": {
      "workingHours": {"start": "09:00", "end": "17:00"},
      "timezone": "Asia/Jakarta",
      "intervalMinutes": {"min": 30, "max": 180},
      "pauseDays": [0, 6]
    }
  }'
```

#### 2. Add Conversation Template

```bash
curl -X POST "http://localhost:3000/api/warmer/campaigns/1/templates?userId=your-user-id" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Morning Greeting",
    "category": "greeting",
    "conversationFlow": [
      {
        "message": "Selamat pagi! Apa kabar hari ini?",
        "senderType": "random",
        "receiverType": "random"
      },
      {
        "message": "Pagi! Alhamdulillah baik, kamu gimana?",
        "senderType": "receiver",
        "receiverType": "sender"
      },
      {
        "message": "Baik juga, siap untuk hari yang produktif!",
        "senderType": "sender",
        "receiverType": "receiver"
      }
    ],
    "variables": {
      "name": "Ahmad",
      "company": "PT Example"
    }
  }'
```

---

## API Reference

### Campaign Management

#### Create Campaign

```http
POST /api/warmer/campaigns?userId={userId}
Content-Type: application/json

{
  "name": "Campaign Name",
  "description": "Campaign Description",
  "selectedDevices": ["device1", "device2", "device3"],
  "dailyMessageSettings": {
    "day1_7": {"min": 3, "max": 5},
    "day8_14": {"min": 5, "max": 8},
    "day15_21": {"min": 8, "max": 12},
    "day22_plus": {"min": 10, "max": 15}
  },
  "timingSettings": {
    "workingHours": {"start": "09:00", "end": "17:00"},
    "timezone": "Asia/Jakarta",
    "intervalMinutes": {"min": 30, "max": 180},
    "pauseDays": [0, 6]
  }
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Campaign Name",
    "status": "active",
    "userId": "user-123",
    "selectedDevices": ["device1", "device2", "device3"],
    "totalMessagesSent": 0,
    "totalConversations": 0,
    "startedAt": "2025-06-19T12:00:00.000Z",
    "createdAt": "2025-06-19T12:00:00.000Z"
  },
  "message": "Warmer campaign created successfully"
}
```

#### Get Campaigns

```http
GET /api/warmer/campaigns?userId={userId}&status={status}
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "name": "Campaign Name",
      "status": "active",
      "selectedDevices": ["device1", "device2", "device3"],
      "totalMessagesSent": 42,
      "totalConversations": 15,
      "conversationTemplates": [
        {
          "id": 1,
          "name": "Morning Greeting",
          "category": "greeting",
          "isActive": true,
          "usageCount": 5
        }
      ]
    }
  ]
}
```

#### Campaign Controls

```http
POST /api/warmer/campaigns/{campaignId}/pause?userId={userId}
POST /api/warmer/campaigns/{campaignId}/resume?userId={userId}
POST /api/warmer/campaigns/{campaignId}/stop?userId={userId}
```

### Template Management

#### Create Template

```http
POST /api/warmer/campaigns/{campaignId}/templates?userId={userId}
Content-Type: application/json

{
  "name": "Template Name",
  "category": "casual_chat",
  "conversationFlow": [
    {
      "message": "Message content with {variable}",
      "senderType": "random",
      "receiverType": "random"
    }
  ],
  "variables": {
    "variable": "value"
  },
  "settings": {
    "minDevicesRequired": 2,
    "maxDevicesInConversation": 4,
    "messageDelaySeconds": {"min": 10, "max": 60},
    "canBeRepeated": true,
    "weight": 1
  }
}
```

#### Get Templates

```http
GET /api/warmer/campaigns/{campaignId}/templates?userId={userId}
```

### Analytics & Monitoring

#### Campaign Statistics

```http
GET /api/warmer/campaigns/{campaignId}/stats?userId={userId}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "campaign": {
      "id": 1,
      "name": "Campaign Name",
      "status": "active",
      "totalMessagesSent": 245,
      "totalConversations": 82,
      "startedAt": "2025-06-19T12:00:00.000Z",
      "lastActivityAt": "2025-06-19T18:30:00.000Z"
    },
    "todayMessages": 12,
    "totalLogs": 245,
    "connectedDevices": 3
  }
}
```

#### Conversation Logs

```http
GET /api/warmer/campaigns/{campaignId}/logs?userId={userId}&page=1&limit=50&status={status}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "logs": [
      {
        "id": 1,
        "conversationId": "uuid-123",
        "senderSessionId": "device1",
        "receiverSessionId": "device2",
        "messageContent": "Selamat pagi! Apa kabar?",
        "messageType": "text",
        "sequenceNumber": 1,
        "status": "sent",
        "sentAt": "2025-06-19T09:15:00.000Z",
        "metadata": {
          "templateName": "Morning Greeting",
          "senderAlias": "Device A",
          "receiverAlias": "Device B"
        }
      }
    ],
    "pagination": {
      "page": 1,
      "limit": 50,
      "total": 245,
      "totalPages": 5
    }
  }
}
```

### Utility Endpoints

#### Get Available Devices

```http
GET /api/warmer/devices?userId={userId}
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "sessionId": "device1",
      "alias": "Business Account 1",
      "phoneNumber": "+1234567890",
      "status": "connected",
      "lastConnection": "2025-06-19T18:00:00.000Z"
    }
  ]
}
```

#### Get Default Templates

```http
GET /api/warmer/templates/defaults
```

---

## Configuration Guide

### Daily Message Progression

Configure progressive daily message targets to gradually increase activity:

```json
{
  "dailyMessageSettings": {
    "day1_7": { "min": 3, "max": 5 }, // Week 1: Conservative start
    "day8_14": { "min": 5, "max": 8 }, // Week 2: Moderate increase
    "day15_21": { "min": 8, "max": 12 }, // Week 3: Active engagement
    "day22_plus": { "min": 10, "max": 15 } // Week 4+: Full activity
  }
}
```

**Best Practices:**

- Start conservative to avoid triggering restrictions
- Gradually increase over 3-4 weeks
- Monitor account health during ramp-up
- Adjust based on account response

### Timing Configuration

Control when and how often conversations occur:

```json
{
  "timingSettings": {
    "workingHours": { "start": "09:00", "end": "17:00" },
    "timezone": "Asia/Jakarta",
    "intervalMinutes": { "min": 30, "max": 180 },
    "pauseDays": [0, 6] // 0=Sunday, 6=Saturday
  }
}
```

**Configuration Options:**

- **workingHours**: Define active conversation hours
- **timezone**: Set local timezone for scheduling
- **intervalMinutes**: Gap between conversation rounds
- **pauseDays**: Days to pause activity (0=Sunday, 1=Monday, etc.)

### Template Settings

Fine-tune conversation behavior:

```json
{
  "settings": {
    "minDevicesRequired": 2,
    "maxDevicesInConversation": 4,
    "messageDelaySeconds": { "min": 10, "max": 60 },
    "canBeRepeated": true,
    "weight": 1
  }
}
```

**Parameters:**

- **minDevicesRequired**: Minimum devices needed to execute template
- **maxDevicesInConversation**: Maximum devices in single conversation
- **messageDelaySeconds**: Delay between individual messages
- **canBeRepeated**: Whether template can be reused
- **weight**: Selection probability (higher = more likely)

---

## Template System

### Conversation Flow Structure

Templates define the conversation sequence:

```json
{
  "conversationFlow": [
    {
      "message": "Selamat pagi! Apa kabar hari ini?",
      "senderType": "random",
      "receiverType": "random"
    },
    {
      "message": "Pagi! Alhamdulillah baik, kamu gimana?",
      "senderType": "receiver", // Previous receiver becomes sender
      "receiverType": "sender" // Previous sender becomes receiver
    },
    {
      "message": "Baik juga, siap untuk hari yang produktif!",
      "senderType": "sender",
      "receiverType": "receiver"
    }
  ]
}
```

### Variable System

Use variables for dynamic content:

```json
{
  "variables": {
    "name": "Ahmad",
    "company": "PT Example",
    "product": "WhatsApp API"
  },
  "conversationFlow": [
    {
      "message": "Halo {name}, bagaimana kabar {company}?",
      "senderType": "random",
      "receiverType": "random"
    }
  ]
}
```

**Built-in Variables:**

- `{time}` - Current time (HH:MM format)
- `{date}` - Current date (DD/MM/YYYY format)
- `{day}` - Current day name (e.g., "Senin")

### Template Categories

Organize templates by conversation type:

- **greeting**: Morning/evening greetings
- **casual_chat**: Informal conversations
- **business_talk**: Work-related discussions
- **follow_up**: Check-ins and updates
- **question_answer**: Q&A exchanges
- **sharing_update**: News and information sharing
- **planning**: Scheduling and coordination
- **random**: Miscellaneous conversations

### Example Templates

#### Business Check-in Template

```json
{
  "name": "Business Check-in",
  "category": "business_talk",
  "conversationFlow": [
    {
      "message": "Halo {name}, bagaimana progress project hari ini?",
      "senderType": "random",
      "receiverType": "random"
    },
    {
      "message": "Alhamdulillah lancar, target tercapai 80%. Kamu gimana?",
      "senderType": "receiver",
      "receiverType": "sender"
    },
    {
      "message": "Bagus! Kita lanjut meeting besok jam 10 ya.",
      "senderType": "sender",
      "receiverType": "receiver"
    }
  ],
  "variables": {
    "name": "Team",
    "project": "API Development"
  }
}
```

#### Casual Friday Template

```json
{
  "name": "Casual Friday",
  "category": "casual_chat",
  "conversationFlow": [
    {
      "message": "Wah hari Jumat nih, ada rencana weekend?",
      "senderType": "random",
      "receiverType": "random"
    },
    {
      "message": "Mau santai aja di rumah, kamu gimana?",
      "senderType": "receiver",
      "receiverType": "sender"
    },
    {
      "message": "Sama, butuh istirahat setelah minggu yang sibuk 😊",
      "senderType": "sender",
      "receiverType": "receiver"
    }
  ]
}
```

---

## Campaign Management

### Campaign Lifecycle

```
Created → Active → [Paused] → [Resumed] → Stopped/Completed
```

#### Campaign States

1. **Active**: Campaign is running and sending messages
2. **Paused**: Temporarily stopped, can be resumed
3. **Stopped**: Permanently stopped, cannot be resumed
4. **Completed**: Finished successfully

### Campaign Controls

#### Pause Campaign

Temporarily stop message sending while preserving settings:

```bash
curl -X POST "http://localhost:3000/api/warmer/campaigns/1/pause?userId=user-123"
```

#### Resume Campaign

Restart a paused campaign:

```bash
curl -X POST "http://localhost:3000/api/warmer/campaigns/1/resume?userId=user-123"
```

#### Stop Campaign

Permanently stop a campaign:

```bash
curl -X POST "http://localhost:3000/api/warmer/campaigns/1/stop?userId=user-123"
```

### Execution Logic

The warmer service executes campaigns every 15 minutes with the following logic:

1. **Load Active Campaigns**: Get all campaigns with status "active"
2. **Check Working Hours**: Verify current time is within configured hours
3. **Validate Devices**: Ensure minimum connected devices are available
4. **Calculate Daily Target**: Determine messages to send based on campaign age
5. **Check Interval**: Verify enough time has passed since last message
6. **Select Template**: Choose template using weighted random selection
7. **Execute Conversation**: Send messages with realistic delays
8. **Log Results**: Record all messages and outcomes

### Device Requirements

- **Minimum Devices**: 3 devices per campaign (recommended)
- **Device Status**: Must be "connected" with active WhatsApp sessions
- **Phone Numbers**: Each device must have a verified phone number
- **Cross-Communication**: Devices send messages to each other

---

## Analytics & Monitoring

### Campaign Statistics

Monitor campaign performance with comprehensive metrics:

#### Key Metrics

- **Today's Messages**: Messages sent in current day
- **Total Messages**: Cumulative message count
- **Total Conversations**: Number of conversation instances
- **Connected Devices**: Currently active devices
- **Success Rate**: Percentage of successful message deliveries
- **Template Usage**: Distribution of template utilization

#### Performance Tracking

```json
{
  "dailyStats": {
    "date": "2025-06-19",
    "messagesSent": 12,
    "conversationsStarted": 4,
    "successRate": 95.8,
    "averageDelay": 45.2
  },
  "weeklyTrend": [
    { "date": "2025-06-13", "messages": 8 },
    { "date": "2025-06-14", "messages": 10 },
    { "date": "2025-06-15", "messages": 12 },
    { "date": "2025-06-16", "messages": 15 },
    { "date": "2025-06-17", "messages": 11 },
    { "date": "2025-06-18", "messages": 9 },
    { "date": "2025-06-19", "messages": 12 }
  ]
}
```

### Conversation Logs

Detailed logging of all warmer activities:

#### Log Fields

- **Conversation ID**: Unique identifier for conversation instance
- **Template Used**: Which template generated the conversation
- **Participants**: Sender and receiver devices
- **Message Content**: Actual message sent (with variables resolved)
- **Timing**: Send time, delays, and sequence
- **Status**: Success/failure with error details
- **Metadata**: Additional context and debugging info

#### Log Analysis

```sql
-- Messages sent today
SELECT COUNT(*) FROM warmer_conversation_logs
WHERE DATE(sentAt) = CURDATE() AND status = 'sent';

-- Success rate by template
SELECT
    t.name,
    COUNT(l.id) as total_uses,
    SUM(CASE WHEN l.status = 'sent' THEN 1 ELSE 0 END) as successful,
    ROUND(SUM(CASE WHEN l.status = 'sent' THEN 1 ELSE 0 END) * 100.0 / COUNT(l.id), 2) as success_rate
FROM warmer_conversation_templates t
LEFT JOIN warmer_conversation_logs l ON t.id = l.templateId
GROUP BY t.id, t.name;

-- Daily message distribution
SELECT
    DATE(sentAt) as date,
    COUNT(*) as messages_sent,
    COUNT(DISTINCT conversationId) as conversations
FROM warmer_conversation_logs
WHERE sentAt >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
GROUP BY DATE(sentAt)
ORDER BY date DESC;
```

---

## Testing Interface

### Web Interface Features

Access the comprehensive testing interface at:

```
http://localhost:3000/warmer-testing.html
```

#### Campaign Management Tab

- **Create Campaigns**: Visual form with device selection
- **View Campaigns**: List all campaigns with status indicators
- **Campaign Controls**: One-click pause/resume/stop buttons
- **Device Selection**: Interactive device picker with status

#### Template Management Tab

- **Template Builder**: Create multi-step conversation flows
- **Dynamic Steps**: Add/remove conversation steps
- **Category Selection**: Organize templates by type
- **Variable Configuration**: Set custom variables

#### Analytics Tab

- **Real-time Statistics**: Live campaign performance metrics
- **Visual Dashboard**: Charts and graphs for data visualization
- **Campaign Comparison**: Compare multiple campaign performance
- **Export Data**: Download analytics for external analysis

#### Devices Tab

- **Device Overview**: All available devices and their status
- **Connection Monitoring**: Real-time device connection status
- **Device Details**: Phone numbers, aliases, last activity

### API Testing Examples

#### Test Campaign Creation

```bash
# Create test campaign
curl -X POST "http://localhost:3000/api/warmer/campaigns?userId=test-user" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Campaign",
    "selectedDevices": ["device1", "device2", "device3"],
    "dailyMessageSettings": {
      "day1_7": {"min": 2, "max": 3}
    }
  }'
```

#### Test Template Creation

```bash
# Create simple template
curl -X POST "http://localhost:3000/api/warmer/campaigns/1/templates?userId=test-user" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Template",
    "conversationFlow": [
      {"message": "Hello!", "senderType": "random", "receiverType": "random"},
      {"message": "Hi there!", "senderType": "receiver", "receiverType": "sender"}
    ]
  }'
```

#### Monitor Campaign

```bash
# Get campaign statistics
curl "http://localhost:3000/api/warmer/campaigns/1/stats?userId=test-user"

# Get conversation logs
curl "http://localhost:3000/api/warmer/campaigns/1/logs?userId=test-user&limit=10"
```

---

## Troubleshooting

### Common Issues

#### 1. Campaign Not Sending Messages

**Symptoms:**

- Campaign status is "active" but no messages in logs
- Analytics show 0 messages today

**Possible Causes & Solutions:**

**Not enough connected devices:**

```bash
# Check device status
curl "http://localhost:3000/api/warmer/devices?userId=your-user-id"

# Ensure at least 2-3 devices show status: "connected"
```

**Outside working hours:**

```json
// Check timingSettings in campaign
{
  "workingHours": { "start": "09:00", "end": "17:00" },
  "timezone": "Asia/Jakarta"
}
```

**Daily target already reached:**

```bash
# Check today's message count vs daily target
curl "http://localhost:3000/api/warmer/campaigns/1/stats?userId=your-user-id"
```

**No active templates:**

```bash
# Verify templates exist and are active
curl "http://localhost:3000/api/warmer/campaigns/1/templates?userId=your-user-id"
```

#### 2. Messages Failing to Send

**Symptoms:**

- Logs show status: "failed"
- Error messages in conversation logs

**Common Solutions:**

**Device disconnected:**

```bash
# Check WhatsApp device connections
curl "http://localhost:3000/api/whatsapp/users/your-user-id/devices"

# Reconnect devices if needed
curl -X POST "http://localhost:3000/api/whatsapp/devices/device-id/login"
```

**Invalid phone numbers:**

```sql
-- Check device phone numbers
SELECT sessionId, phoneNumber, status FROM devices
WHERE userId = 'your-user-id';
```

**Rate limiting:**

```json
// Increase message delays in template settings
{
  "settings": {
    "messageDelaySeconds": { "min": 30, "max": 120 }
  }
}
```

#### 3. Templates Not Being Selected

**Symptoms:**

- Some templates never used
- Uneven template distribution

**Solutions:**

**Adjust template weights:**

```json
{
  "settings": {
    "weight": 2 // Higher weight = more likely to be selected
  }
}
```

**Check template requirements:**

```json
{
  "settings": {
    "minDevicesRequired": 2, // Ensure enough devices available
    "maxDevicesInConversation": 4
  }
}
```

#### 4. Service Not Starting

**Symptoms:**

- Warmer service initialization fails
- No cron jobs scheduled

**Check server logs:**

```bash
# Look for warmer initialization messages
tail -f logs/app.log | grep WARMER

# Expected output:
# [WARMER] Initializing Warmer Service...
# [WARMER] Loaded X active campaigns
# [WARMER] Cron job scheduled to run every 15 minutes
# [WARMER] Warmer Service initialized successfully
```

**Database connection issues:**

```bash
# Verify database tables exist
mysql -u user -p database_name -e "SHOW TABLES LIKE 'warmer_%';"

# Should show:
# warmer_campaigns
# warmer_conversation_templates
# warmer_conversation_logs
```

### Debug Mode

Enable detailed logging for troubleshooting:

```javascript
// Add to environment variables
DEBUG_WARMER = true;

// Or modify WarmerService.js temporarily
console.log("[WARMER-DEBUG]", "Detailed debug information");
```

### Performance Monitoring

Monitor system performance:

```sql
-- Check campaign execution frequency
SELECT
    campaignId,
    COUNT(*) as executions,
    AVG(TIMESTAMPDIFF(SECOND, LAG(sentAt) OVER (PARTITION BY campaignId ORDER BY sentAt), sentAt)) as avg_interval_seconds
FROM warmer_conversation_logs
WHERE DATE(sentAt) = CURDATE()
GROUP BY campaignId;

-- Identify slow templates
SELECT
    t.name,
    AVG(TIMESTAMPDIFF(SECOND, l.sentAt, l.updatedAt)) as avg_execution_time
FROM warmer_conversation_templates t
JOIN warmer_conversation_logs l ON t.id = l.templateId
GROUP BY t.id, t.name
ORDER BY avg_execution_time DESC;
```

---

## Best Practices

### Campaign Design

#### 1. Device Selection

- **Minimum 3 devices** per campaign for natural conversations
- **Maximum 6 devices** to avoid complexity
- **Similar account types** (all business or all personal)
- **Geographic proximity** for realistic timing

#### 2. Message Progression

```json
// Recommended progression
{
  "day1_7": { "min": 2, "max": 4 }, // Very conservative start
  "day8_14": { "min": 4, "max": 7 }, // Gradual increase
  "day15_21": { "min": 6, "max": 10 }, // Moderate activity
  "day22_plus": { "min": 8, "max": 12 } // Steady state
}
```

#### 3. Timing Strategy

- **Business Hours Only**: 9 AM - 5 PM local time
- **Weekday Focus**: Pause on weekends for business accounts
- **Random Intervals**: 30 minutes to 3 hours between conversations
- **Avoid Patterns**: Don't send at exact same times daily

### Template Creation

#### 1. Natural Language

```json
// Good: Natural, conversational
{
  "message": "Halo! Gimana kabar project kemarin?"
}

// Avoid: Too formal or robotic
{
  "message": "Selamat pagi. Mohon informasi status proyek."
}
```

#### 2. Variable Usage

```json
// Use variables for personalization
{
  "message": "Hi {name}, sudah selesai meeting dengan {client}?",
  "variables": {
    "name": "Ahmad",
    "client": "PT ABC"
  }
}
```

#### 3. Conversation Flow

- **2-4 messages** per conversation (optimal)
- **Logical responses** that make sense
- **Natural endings** to conversations
- **Varied content** to avoid repetition

### Security & Compliance

#### 1. Account Safety

- **Start slowly** with new accounts
- **Monitor restrictions** and warnings
- **Diversify content** across templates
- **Respect platform limits**

#### 2. Data Privacy

- **No sensitive information** in templates
- **Generic business content** only
- **Compliance with local laws**
- **Regular content audits**

#### 3. Monitoring

- **Daily statistics review**
- **Error rate monitoring**
- **Account health checks**
- **Performance optimization**

### Scaling Strategies

#### 1. Multiple Campaigns

- **Separate by account type** (business, personal)
- **Geographic segmentation**
- **Different timing patterns**
- **Varied message volumes**

#### 2. Template Management

- **Regular content updates**
- **Seasonal adjustments**
- **Performance-based optimization**
- **A/B testing of messages**

#### 3. Resource Optimization

- **Database maintenance**
- **Log rotation policies**
- **Performance monitoring**
- **Capacity planning**

---

## Security Considerations

### Access Control

#### API Security

- **No authentication required** for warmer endpoints (by design)
- **User ID validation** in all requests
- **Input sanitization** for all parameters
- **Rate limiting** on API endpoints

#### Database Security

```sql
-- Implement proper indexes for performance
CREATE INDEX idx_warmer_campaigns_user_status ON warmer_campaigns(userId, status);
CREATE INDEX idx_warmer_logs_campaign_date ON warmer_conversation_logs(campaignId, DATE(sentAt));

-- Regular cleanup of old logs
DELETE FROM warmer_conversation_logs
WHERE sentAt < DATE_SUB(NOW(), INTERVAL 90 DAY);
```

### Data Protection

#### Sensitive Information

- **No personal data** in templates
- **Generic conversation content**
- **Anonymized device references**
- **Encrypted database connections**

#### Audit Trail

```sql
-- Track all campaign modifications
CREATE TABLE warmer_audit_log (
    id BIGINT PRIMARY KEY AUTO_INCREMENT,
    userId VARCHAR(255),
    action VARCHAR(100),
    resourceType VARCHAR(50),
    resourceId BIGINT,
    oldValues TEXT,
    newValues TEXT,
    createdAt TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Compliance

#### Platform Compliance

- **WhatsApp Business Policy** adherence
- **No spam content** in messages
- **Respect user privacy**
- **Follow platform guidelines**

#### Legal Compliance

- **Data protection laws** (GDPR, etc.)
- **Business communication regulations**
- **Local messaging laws**
- **Industry-specific requirements**

---

## Advanced Configuration

### Custom Scheduling

For advanced users, modify the cron schedule:

```javascript
// In WarmerService.js - modify setupCronJobs()
const warmerJob = cron.schedule(
  "*/10 * * * *", // Every 10 minutes instead of 15
  async () => {
    try {
      await this.executeWarmerRound();
    } catch (error) {
      console.error("[WARMER] Error in cron execution:", error);
    }
  }
);
```

### Database Optimization

#### Partitioning for Large Scale

```sql
-- Partition conversation logs by date for better performance
ALTER TABLE warmer_conversation_logs
PARTITION BY RANGE (TO_DAYS(sentAt)) (
    PARTITION p202501 VALUES LESS THAN (TO_DAYS('2025-02-01')),
    PARTITION p202502 VALUES LESS THAN (TO_DAYS('2025-03-01')),
    PARTITION p202503 VALUES LESS THAN (TO_DAYS('2025-04-01')),
    PARTITION p_future VALUES LESS THAN MAXVALUE
);
```

#### Performance Indexes

```sql
-- Optimize for common queries
CREATE INDEX idx_logs_campaign_status_date ON warmer_conversation_logs(campaignId, status, DATE(sentAt));
CREATE INDEX idx_templates_campaign_active_weight ON warmer_conversation_templates(campaignId, isActive, JSON_EXTRACT(settings, '$.weight'));
```

### Integration Extensions

#### Webhook Integration

```javascript
// Add webhook notifications for campaign events
async function notifyWebhook(event, data) {
  if (config.warmer.webhookUrl) {
    await fetch(config.warmer.webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event,
        data,
        timestamp: new Date().toISOString(),
      }),
    });
  }
}

// Usage in campaign execution
await notifyWebhook("conversation_completed", {
  campaignId: campaign.id,
  conversationId: conversationId,
  messageCount: conversationFlow.length,
});
```

#### External Template Sources

```javascript
// Load templates from external API
async function loadExternalTemplates(campaignId) {
  const response = await fetch(
    `${config.templateApi}/campaigns/${campaignId}/templates`
  );
  const templates = await response.json();

  for (const template of templates) {
    await WarmerConversationTemplate.upsert({
      campaignId,
      ...template,
      source: "external",
    });
  }
}
```

---

## Conclusion

The WhatsApp Warmer System provides a comprehensive solution for maintaining account activity through automated cross-device conversations. With proper configuration and monitoring, it helps businesses maintain healthy WhatsApp accounts while avoiding restrictions.

### Key Takeaways

- ✅ **Start Conservative**: Begin with low message volumes and gradually increase
- ✅ **Monitor Performance**: Regular analytics review and optimization
- ✅ **Natural Content**: Create realistic, conversational templates
- ✅ **Device Management**: Maintain stable connections across all devices
- ✅ **Compliance Focus**: Adhere to platform policies and legal requirements

### Support & Maintenance

- **Regular Updates**: Keep templates fresh and relevant
- **Performance Monitoring**: Track success rates and adjust accordingly
- **Security Audits**: Regular review of access and data handling
- **Backup Strategy**: Maintain backups of campaigns and templates

### Future Enhancements

- **AI-Generated Templates**: Dynamic conversation generation
- **Advanced Analytics**: Machine learning insights
- **Multi-Platform Support**: Extension to other messaging platforms
- **Enterprise Features**: Advanced user management and reporting

---

_This documentation covers the complete WhatsApp Warmer System as implemented on June 19, 2025. For technical support or feature requests, please refer to the system administrator or development team._
