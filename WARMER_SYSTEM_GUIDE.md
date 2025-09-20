# WhatsApp Cross-Device Warmer System

## Overview

The WhatsApp Warmer System allows users to create automated cross-device conversations between their multiple WhatsApp devices. This helps maintain device activity and warmth through natural conversation patterns.

## Key Features

- **Cross-Device Conversations**: Multiple devices talk to each other automatically
- **Editable Templates**: Predefined conversation flows that can be customized
- **Smart Scheduling**: Progressive daily message targets with customizable timing
- **Random Natural Patterns**: Randomized conversation selection and timing
- **Comprehensive Analytics**: Track campaign performance and message statistics
- **Campaign Management**: Full control over warmer campaigns (start, pause, resume, stop)

## System Architecture

### Models

- **WarmerCampaign**: Main campaign configuration and statistics
- **WarmerConversationTemplate**: Editable conversation templates
- **WarmerConversationLog**: Complete log of all warmer messages

### Services

- **WarmerService**: Core engine that manages campaigns and executes conversations
- **Cron Jobs**: Automated execution every 15 minutes

## API Endpoints

### Campaign Management

#### Create Campaign

```
POST /api/warmer/campaigns?userId={userId}
```

**Request Body:**

```json
{
  "name": "My Warmer Campaign",
  "description": "Cross-device warming for business accounts",
  "selectedDevices": [
    "user_123_device_A",
    "user_123_device_B",
    "user_123_device_C"
  ],
  "dailyMessageSettings": {
    "day1_7": { "min": 3, "max": 5 },
    "day8_14": { "min": 5, "max": 8 },
    "day15_21": { "min": 8, "max": 12 },
    "day22_plus": { "min": 10, "max": 15 }
  },
  "timingSettings": {
    "workingHours": { "start": "09:00", "end": "17:00" },
    "timezone": "Asia/Jakarta",
    "intervalMinutes": { "min": 30, "max": 180 },
    "pauseDays": [0, 6]
  }
}
```

#### Get Campaigns

```
GET /api/warmer/campaigns?userId={userId}&status=active
```

#### Campaign Controls

```
POST /api/warmer/campaigns/{campaignId}/pause?userId={userId}
POST /api/warmer/campaigns/{campaignId}/resume?userId={userId}
POST /api/warmer/campaigns/{campaignId}/stop?userId={userId}
```

### Conversation Templates

#### Create Template

```
POST /api/warmer/campaigns/{campaignId}/templates?userId={userId}
```

**Request Body:**

```json
{
  "name": "Morning Greeting",
  "category": "casual_chat",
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
  },
  "settings": {
    "minDevicesRequired": 2,
    "maxDevicesInConversation": 3,
    "messageDelaySeconds": { "min": 10, "max": 60 },
    "canBeRepeated": true,
    "weight": 1
  }
}
```

#### Get Templates

```
GET /api/warmer/campaigns/{campaignId}/templates?userId={userId}
```

### Analytics

#### Campaign Statistics

```
GET /api/warmer/campaigns/{campaignId}/stats?userId={userId}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "campaign": {...},
    "todayMessages": 12,
    "totalLogs": 245,
    "connectedDevices": 3,
    "weeklyStats": [...],
    "templateStats": [...]
  }
}
```

#### Conversation Logs

```
GET /api/warmer/campaigns/{campaignId}/logs?userId={userId}&page=1&limit=50
```

### Utility Endpoints

#### Get Available Devices

```
GET /api/warmer/devices?userId={userId}
```

#### Get Default Templates

```
GET /api/warmer/templates/defaults
```

## Configuration Guide

### Daily Message Progression

The system supports progressive daily message targets:

- **Week 1 (day1_7)**: Start conservative (3-5 messages/day)
- **Week 2 (day8_14)**: Increase activity (5-8 messages/day)
- **Week 3 (day15_21)**: More active (8-12 messages/day)
- **Week 4+ (day22_plus)**: Full activity (10-15 messages/day)

### Timing Settings

```json
{
  "workingHours": { "start": "09:00", "end": "17:00" },
  "timezone": "Asia/Jakarta",
  "intervalMinutes": { "min": 30, "max": 180 },
  "pauseDays": [0, 6] // 0=Sunday, 6=Saturday
}
```

### Conversation Flow

Each message in a conversation flow includes:

- **message**: The text content (supports variables like `{name}`, `{time}`, `{date}`)
- **senderType**: "random" or specific logic
- **receiverType**: "random" or specific logic

### Template Variables

Support dynamic content replacement:

- `{name}` - Custom variable
- `{time}` - Current time
- `{date}` - Current date
- `{day}` - Current day name

## Setup Instructions

### 1. Install Dependencies

```bash
npm install uuid
```

### 2. Create Database Tables

```bash
node create-warmer-tables.js
```

### 3. Start the Service

The warmer service will automatically initialize when you start the application:

```bash
npm start
```

### 4. Create Your First Campaign

1. Get your available devices:

   ```
   GET /api/warmer/devices?userId=YOUR_USER_ID
   ```

2. Create a campaign with 3+ devices:

   ```
   POST /api/warmer/campaigns?userId=YOUR_USER_ID
   ```

3. Add conversation templates:

   ```
   POST /api/warmer/campaigns/{campaignId}/templates?userId=YOUR_USER_ID
   ```

4. Monitor the campaign:
   ```
   GET /api/warmer/campaigns/{campaignId}/stats?userId=YOUR_USER_ID
   ```

## Best Practices

### Device Selection

- Use at least 3 devices for natural conversation flow
- Ensure devices are connected and have phone numbers
- Mix different device types/aliases for authenticity

### Conversation Templates

- Create diverse conversation categories (casual, business, follow-up)
- Use natural Indonesian language patterns
- Vary message lengths and styles
- Include realistic delays between messages

### Timing Strategy

- Start with conservative message volumes
- Respect working hours and local timezone
- Avoid suspicious patterns (too regular/mechanical)
- Monitor campaign performance and adjust accordingly

### Template Design

- Create 5-10 different templates per campaign
- Use different conversation lengths (2-5 messages)
- Include varied response patterns
- Test templates before activating campaigns

## Monitoring and Analytics

### Key Metrics

- **Daily message count**: Track progression vs targets
- **Success rate**: Monitor delivery success
- **Device connectivity**: Ensure devices stay connected
- **Template usage**: Balance template rotation
- **Conversation patterns**: Verify natural flow

### Warning Signs

- High failure rates (connection issues)
- Too regular patterns (adjust randomization)
- Low device connectivity (check WhatsApp sessions)
- Unbalanced template usage (adjust weights)

## Troubleshooting

### Common Issues

1. **No messages being sent**:

   - Check device connectivity
   - Verify campaign is active
   - Ensure templates exist and are active
   - Check working hours configuration

2. **High failure rates**:

   - Verify device phone numbers
   - Check WhatsApp session status
   - Review error logs

3. **Templates not varied**:
   - Adjust template weights
   - Add more templates
   - Check template activation status

### Logs and Debugging

Check application logs for warmer activity:

```
[WARMER] Starting warmer execution round...
[WARMER] Campaign Test Campaign: Daily target reached (5/5)
[WARMER] Message sent: Device A → Device B
```

Monitor conversation logs via API:

```
GET /api/warmer/campaigns/{campaignId}/logs?status=failed
```

## Security Considerations

- Always validate userId ownership of campaigns and devices
- Implement rate limiting on warmer API endpoints
- Monitor for suspicious conversation patterns
- Ensure WhatsApp Terms of Service compliance
- Log all warmer activities for audit trails

## Future Enhancements

Potential improvements:

- AI-generated conversation content
- Advanced conversation branching
- Sentiment analysis for natural responses
- Integration with business workflows
- Multi-language template support
- Advanced analytics dashboard
