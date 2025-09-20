# Warmer System API

Complete guide for automated cross-device conversation system to warm up WhatsApp business accounts naturally.

## 📋 Overview

The Warmer System automates conversations between multiple WhatsApp devices to establish natural messaging patterns, helping warm up business accounts and avoid detection. It simulates realistic human conversations with progressive daily targets.

### Key Features

- **Cross-Device Conversations**: Automated chats between multiple devices
- **Progressive Scaling**: Gradual increase in daily message volume
- **Natural Patterns**: Realistic conversation flows and timing
- **Template System**: Customizable conversation templates
- **Smart Scheduling**: Working hours, intervals, and pause days
- **Analytics**: Comprehensive performance tracking
- **Campaign Management**: Multiple warming campaigns

### Important Note

⚠️ **Warmer API endpoints do NOT require authentication** - they use `/api/warmer` base URL instead of `/api/whatsapp`

## 🔧 Base Configuration

```javascript
// Warmer service setup (NO authentication required)
const axios = require("axios");

class WarmerService {
  constructor(baseURL = "http://localhost:3000") {
    this.client = axios.create({
      baseURL: `${baseURL}/api/warmer`,
      headers: {
        "Content-Type": "application/json",
      },
    });
  }
}

// Usage
const warmerService = new WarmerService();
```

---

## 🚀 Campaign Management

### Create Campaign

**Endpoint:** `POST /api/warmer/campaigns`

**Description:** Creates a new warming campaign with specified devices and settings.

```javascript
// Create warming campaign
async function createCampaign(campaignData) {
  const response = await warmerService.client.post("/campaigns", campaignData);
  return response.data;
}

// Usage example
const campaign = await createCampaign({
  name: "Business Account Warming",
  description: "Warm up new business accounts gradually",
  userId: "user123",
  deviceIds: ["device1", "device2", "device3"],
  dailyMessageSettings: {
    day1_7: { min: 3, max: 5 }, // Week 1: Conservative
    day8_14: { min: 5, max: 8 }, // Week 2: Moderate
    day15_21: { min: 8, max: 12 }, // Week 3: Active
    day22_plus: { min: 10, max: 15 }, // Week 4+: Full activity
  },
  timingSettings: {
    workingHours: { start: "09:00", end: "17:00" },
    timezone: "Asia/Jakarta",
    intervalMinutes: { min: 30, max: 180 },
    pauseDays: [0, 6], // Sunday and Saturday
  },
  status: "active",
});

console.log("Campaign created:", campaign.data.id);
```

**Request Body:**

```json
{
  "name": "Business Account Warming",
  "description": "Warm up new business accounts gradually",
  "userId": "user123",
  "deviceIds": ["device1", "device2", "device3"],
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
  },
  "status": "active"
}
```

**Response:**

```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Business Account Warming",
    "description": "Warm up new business accounts gradually",
    "userId": "user123",
    "deviceIds": ["device1", "device2", "device3"],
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
    },
    "status": "active",
    "createdAt": "2025-06-19T12:00:00.000Z",
    "startedAt": null,
    "statistics": {
      "totalConversations": 0,
      "totalMessages": 0,
      "averageDaily": 0
    }
  }
}
```

### Get Campaigns

**Endpoint:** `GET /api/warmer/campaigns`

**Description:** Retrieves all warming campaigns with optional filtering.

```javascript
// Get all campaigns
async function getCampaigns(userId = null, status = null) {
  const params = {};
  if (userId) params.userId = userId;
  if (status) params.status = status;

  const response = await warmerService.client.get("/campaigns", { params });
  return response.data;
}

// Usage examples
const allCampaigns = await getCampaigns();
const userCampaigns = await getCampaigns("user123");
const activeCampaigns = await getCampaigns(null, "active");
```

### Update Campaign

**Endpoint:** `PUT /api/warmer/campaigns/{campaignId}`

**Description:** Updates campaign settings and configuration.

```javascript
// Update campaign
async function updateCampaign(campaignId, updates) {
  const response = await warmerService.client.put(
    `/campaigns/${campaignId}`,
    updates
  );
  return response.data;
}

// Usage examples
await updateCampaign(1, {
  dailyMessageSettings: {
    day1_7: { min: 2, max: 4 }, // More conservative
    day8_14: { min: 4, max: 7 },
    day15_21: { min: 6, max: 10 },
    day22_plus: { min: 8, max: 12 },
  },
});

await updateCampaign(1, {
  status: "paused",
});
```

### Delete Campaign

**Endpoint:** `DELETE /api/warmer/campaigns/{campaignId}`

**Description:** Permanently deletes a campaign and all associated data.

```javascript
// Delete campaign
async function deleteCampaign(campaignId) {
  const response = await warmerService.client.delete(
    `/campaigns/${campaignId}`
  );
  return response.data;
}

// Usage
await deleteCampaign(1);
```

---

## 💬 Conversation Templates

### Create Template

**Endpoint:** `POST /api/warmer/templates`

**Description:** Creates a new conversation template with message flows.

```javascript
// Create conversation template
async function createTemplate(templateData) {
  const response = await warmerService.client.post("/templates", templateData);
  return response.data;
}

// Usage example
const template = await createTemplate({
  name: "Casual Business Chat",
  description: "Natural business conversation flow",
  userId: "user123",
  conversationFlow: [
    {
      step: 1,
      message: "Selamat pagi! Bagaimana kabarnya hari ini?",
      senderType: "initiator",
      receiverType: "responder",
    },
    {
      step: 2,
      message: "Pagi! Alhamdulillah baik, kamu gimana?",
      senderType: "responder",
      receiverType: "initiator",
    },
    {
      step: 3,
      message: "Baik juga. Btw, udah denger kabar tentang project baru?",
      senderType: "initiator",
      receiverType: "responder",
    },
    {
      step: 4,
      message: "Yang mana nih? Yang di Jakarta kemarin?",
      senderType: "responder",
      receiverType: "initiator",
    },
    {
      step: 5,
      message: "Iya betul! Kayaknya menarik banget tuh.",
      senderType: "initiator",
      receiverType: "responder",
    },
  ],
  settings: {
    minDevicesRequired: 2,
    maxDevicesInConversation: 4,
    messageDelaySeconds: { min: 10, max: 60 },
    canBeRepeated: true,
    weight: 1,
  },
});
```

**Request Body:**

```json
{
  "name": "Casual Business Chat",
  "description": "Natural business conversation flow",
  "userId": "user123",
  "conversationFlow": [
    {
      "step": 1,
      "message": "Selamat pagi! Bagaimana kabarnya hari ini?",
      "senderType": "initiator",
      "receiverType": "responder"
    },
    {
      "step": 2,
      "message": "Pagi! Alhamdulillah baik, kamu gimana?",
      "senderType": "responder",
      "receiverType": "initiator"
    }
  ],
  "settings": {
    "minDevicesRequired": 2,
    "maxDevicesInConversation": 4,
    "messageDelaySeconds": { "min": 10, "max": 60 },
    "canBeRepeated": true,
    "weight": 1
  }
}
```

### Get Templates

**Endpoint:** `GET /api/warmer/templates`

**Description:** Retrieves conversation templates with optional filtering.

```javascript
// Get templates
async function getTemplates(userId = null) {
  const params = userId ? { userId } : {};
  const response = await warmerService.client.get("/templates", { params });
  return response.data;
}

// Usage
const templates = await getTemplates("user123");
console.log(`Found ${templates.data.length} templates`);
```

### Update Template

**Endpoint:** `PUT /api/warmer/templates/{templateId}`

**Description:** Updates template content and settings.

```javascript
// Update template
async function updateTemplate(templateId, updates) {
  const response = await warmerService.client.put(
    `/templates/${templateId}`,
    updates
  );
  return response.data;
}

// Usage
await updateTemplate(1, {
  conversationFlow: [
    // Updated conversation flow
    {
      step: 1,
      message: "Halo! Apa kabar hari ini?",
      senderType: "initiator",
      receiverType: "responder",
    },
  ],
});
```

---

## 📊 Analytics & Monitoring

### Get Campaign Analytics

**Endpoint:** `GET /api/warmer/campaigns/{campaignId}/analytics`

**Description:** Retrieves detailed analytics for a specific campaign.

```javascript
// Get campaign analytics
async function getCampaignAnalytics(
  campaignId,
  dateFrom = null,
  dateTo = null
) {
  const params = {};
  if (dateFrom) params.dateFrom = dateFrom;
  if (dateTo) params.dateTo = dateTo;

  const response = await warmerService.client.get(
    `/campaigns/${campaignId}/analytics`,
    { params }
  );
  return response.data;
}

// Usage
const analytics = await getCampaignAnalytics(1, "2025-06-01", "2025-06-19");
console.log("Total messages:", analytics.data.totalMessages);
```

**Response:**

```json
{
  "success": true,
  "data": {
    "campaignId": 1,
    "dateRange": {
      "from": "2025-06-01T00:00:00.000Z",
      "to": "2025-06-19T23:59:59.999Z"
    },
    "summary": {
      "totalConversations": 45,
      "totalMessages": 287,
      "averageMessagesPerDay": 15.1,
      "averageConversationLength": 6.4,
      "participatingDevices": 3
    },
    "dailyBreakdown": [
      { "date": "2025-06-01", "conversations": 2, "messages": 8 },
      { "date": "2025-06-02", "conversations": 3, "messages": 12 },
      { "date": "2025-06-03", "conversations": 4, "messages": 18 }
    ],
    "deviceParticipation": [
      { "deviceId": "device1", "conversations": 30, "messages": 156 },
      { "deviceId": "device2", "conversations": 28, "messages": 142 },
      { "deviceId": "device3", "conversations": 25, "messages": 131 }
    ],
    "templateUsage": [
      {
        "templateId": 1,
        "templateName": "Casual Business Chat",
        "usageCount": 25
      },
      { "templateId": 2, "templateName": "Morning Greeting", "usageCount": 20 }
    ],
    "weeklyTrend": [
      { "date": "2025-06-13", "messages": 8 },
      { "date": "2025-06-14", "messages": 10 },
      { "date": "2025-06-15", "messages": 12 }
    ]
  }
}
```

### Get System Statistics

**Endpoint:** `GET /api/warmer/statistics`

**Description:** Retrieves overall warmer system statistics.

```javascript
// Get system statistics
async function getSystemStatistics() {
  const response = await warmerService.client.get("/statistics");
  return response.data;
}

// Usage
const stats = await getSystemStatistics();
console.log("Total active campaigns:", stats.data.activeCampaigns);
```

---

## ⚙️ Device Management

### Get Available Devices

**Endpoint:** `GET /api/warmer/devices`

**Description:** Retrieves devices available for warming campaigns.

```javascript
// Get available devices
async function getAvailableDevices(userId = null) {
  const params = userId ? { userId } : {};
  const response = await warmerService.client.get("/devices", { params });
  return response.data;
}

// Usage
const devices = await getAvailableDevices("user123");
console.log("Available devices:", devices.data.length);
```

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "deviceId": "device1",
      "alias": "Business Main",
      "userId": "user123",
      "status": "connected",
      "lastSeen": "2025-06-19T12:00:00.000Z",
      "isAvailableForWarming": true,
      "currentCampaigns": ["campaign1"],
      "statistics": {
        "messagesThisWeek": 45,
        "conversationsThisWeek": 12
      }
    }
  ]
}
```

### Add Device to Campaign

**Endpoint:** `POST /api/warmer/campaigns/{campaignId}/devices`

**Description:** Adds a device to an existing campaign.

```javascript
// Add device to campaign
async function addDeviceToCampaign(campaignId, deviceId) {
  const response = await warmerService.client.post(
    `/campaigns/${campaignId}/devices`,
    {
      deviceId: deviceId,
    }
  );
  return response.data;
}

// Usage
await addDeviceToCampaign(1, "device4");
```

### Remove Device from Campaign

**Endpoint:** `DELETE /api/warmer/campaigns/{campaignId}/devices/{deviceId}`

**Description:** Removes a device from a campaign.

```javascript
// Remove device from campaign
async function removeDeviceFromCampaign(campaignId, deviceId) {
  const response = await warmerService.client.delete(
    `/campaigns/${campaignId}/devices/${deviceId}`
  );
  return response.data;
}

// Usage
await removeDeviceFromCampaign(1, "device4");
```

---

## 🔧 Advanced Integration

### Complete Warmer Management Class

```javascript
class WarmerManager {
  constructor(baseURL = "http://localhost:3000") {
    this.warmerService = new WarmerService(baseURL);
    this.campaigns = new Map();
    this.templates = new Map();
  }

  // Campaign Management
  async createFullCampaign(userId, campaignConfig) {
    try {
      // 1. Create campaign
      const campaign = await this.warmerService.createCampaign({
        name: campaignConfig.name,
        description: campaignConfig.description,
        userId: userId,
        deviceIds: campaignConfig.deviceIds,
        dailyMessageSettings: campaignConfig.dailySettings || {
          day1_7: { min: 3, max: 5 },
          day8_14: { min: 5, max: 8 },
          day15_21: { min: 8, max: 12 },
          day22_plus: { min: 10, max: 15 },
        },
        timingSettings: campaignConfig.timingSettings || {
          workingHours: { start: "09:00", end: "17:00" },
          timezone: "Asia/Jakarta",
          intervalMinutes: { min: 30, max: 180 },
          pauseDays: [0, 6],
        },
        status: "active",
      });

      // 2. Create default templates if none exist
      if (campaignConfig.createDefaultTemplates) {
        await this.createDefaultTemplates(userId);
      }

      // 3. Store campaign locally
      this.campaigns.set(campaign.data.id, campaign.data);

      return campaign.data;
    } catch (error) {
      console.error(
        "Failed to create campaign:",
        error.response?.data || error.message
      );
      throw error;
    }
  }

  async createDefaultTemplates(userId) {
    const defaultTemplates = [
      {
        name: "Morning Greeting",
        description: "Simple morning conversation",
        userId: userId,
        conversationFlow: [
          {
            step: 1,
            message: "Selamat pagi! Semoga harimu menyenangkan.",
            senderType: "initiator",
            receiverType: "responder",
          },
          {
            step: 2,
            message: "Pagi juga! Terima kasih, kamu juga ya.",
            senderType: "responder",
            receiverType: "initiator",
          },
          {
            step: 3,
            message: "Siap mulai aktivitas hari ini nih.",
            senderType: "initiator",
            receiverType: "responder",
          },
          {
            step: 4,
            message: "Semangat! Sukses selalu.",
            senderType: "responder",
            receiverType: "initiator",
          },
        ],
        settings: {
          minDevicesRequired: 2,
          maxDevicesInConversation: 2,
          messageDelaySeconds: { min: 15, max: 45 },
          canBeRepeated: true,
          weight: 1,
        },
      },
      {
        name: "Business Discussion",
        description: "Professional business conversation",
        userId: userId,
        conversationFlow: [
          {
            step: 1,
            message: "Hai, ada update tentang project kemarin?",
            senderType: "initiator",
            receiverType: "responder",
          },
          {
            step: 2,
            message: "Ada, progresnya cukup baik. Tinggal finishing.",
            senderType: "responder",
            receiverType: "initiator",
          },
          {
            step: 3,
            message: "Bagus! Kapan estimasi selesainya?",
            senderType: "initiator",
            receiverType: "responder",
          },
          {
            step: 4,
            message: "Insya Allah minggu depan sudah bisa deliver.",
            senderType: "responder",
            receiverType: "initiator",
          },
          {
            step: 5,
            message: "Perfect! Keep up the good work.",
            senderType: "initiator",
            receiverType: "responder",
          },
        ],
        settings: {
          minDevicesRequired: 2,
          maxDevicesInConversation: 3,
          messageDelaySeconds: { min: 20, max: 90 },
          canBeRepeated: true,
          weight: 2,
        },
      },
    ];

    for (const template of defaultTemplates) {
      try {
        const created = await this.warmerService.createTemplate(template);
        this.templates.set(created.data.id, created.data);
      } catch (error) {
        console.error(
          "Failed to create template:",
          template.name,
          error.message
        );
      }
    }
  }

  // Analytics and Monitoring
  async getCampaignReport(campaignId, days = 7) {
    const endDate = new Date();
    const startDate = new Date(endDate);
    startDate.setDate(startDate.getDate() - days);

    const analytics = await this.warmerService.getCampaignAnalytics(
      campaignId,
      startDate.toISOString().split("T")[0],
      endDate.toISOString().split("T")[0]
    );

    return {
      campaignId,
      period: `${days} days`,
      summary: analytics.data.summary,
      dailyAverage: analytics.data.summary.totalMessages / days,
      recommendations: this.generateRecommendations(analytics.data),
    };
  }

  generateRecommendations(analyticsData) {
    const recommendations = [];
    const { summary } = analyticsData;

    // Message volume recommendations
    if (summary.averageMessagesPerDay < 5) {
      recommendations.push({
        type: "volume",
        priority: "medium",
        message:
          "Consider increasing daily message targets for better warming effect",
      });
    } else if (summary.averageMessagesPerDay > 20) {
      recommendations.push({
        type: "volume",
        priority: "high",
        message:
          "Daily message volume is high, consider reducing to avoid detection",
      });
    }

    // Device participation recommendations
    const deviceCount = analyticsData.deviceParticipation?.length || 0;
    if (deviceCount < 2) {
      recommendations.push({
        type: "devices",
        priority: "high",
        message:
          "Add more devices to create more natural conversation patterns",
      });
    }

    // Template diversity recommendations
    const templateCount = analyticsData.templateUsage?.length || 0;
    if (templateCount < 3) {
      recommendations.push({
        type: "templates",
        priority: "medium",
        message: "Create more conversation templates for better variety",
      });
    }

    return recommendations;
  }

  // Bulk Operations
  async pauseAllCampaigns(userId) {
    const campaigns = await this.warmerService.getCampaigns(userId, "active");
    const results = [];

    for (const campaign of campaigns.data) {
      try {
        await this.warmerService.updateCampaign(campaign.id, {
          status: "paused",
        });
        results.push({ campaignId: campaign.id, success: true });
      } catch (error) {
        results.push({
          campaignId: campaign.id,
          success: false,
          error: error.message,
        });
      }
    }

    return results;
  }

  async resumeAllCampaigns(userId) {
    const campaigns = await this.warmerService.getCampaigns(userId, "paused");
    const results = [];

    for (const campaign of campaigns.data) {
      try {
        await this.warmerService.updateCampaign(campaign.id, {
          status: "active",
        });
        results.push({ campaignId: campaign.id, success: true });
      } catch (error) {
        results.push({
          campaignId: campaign.id,
          success: false,
          error: error.message,
        });
      }
    }

    return results;
  }
}

// Usage
const warmerManager = new WarmerManager();

// Create complete warming setup
const campaign = await warmerManager.createFullCampaign("user123", {
  name: "Business Warming Campaign",
  description: "Comprehensive business account warming",
  deviceIds: ["device1", "device2", "device3"],
  createDefaultTemplates: true,
  dailySettings: {
    day1_7: { min: 2, max: 4 },
    day8_14: { min: 4, max: 7 },
    day15_21: { min: 6, max: 10 },
    day22_plus: { min: 8, max: 12 },
  },
});

// Get campaign report
const report = await warmerManager.getCampaignReport(campaign.id, 14);
console.log("Campaign performance:", report);
```

---

## 🚨 Best Practices & Guidelines

### Campaign Configuration Best Practices

```javascript
// Conservative warming strategy
const conservativeConfig = {
  dailyMessageSettings: {
    day1_7: { min: 2, max: 4 }, // Very conservative start
    day8_14: { min: 4, max: 7 }, // Gradual increase
    day15_21: { min: 6, max: 10 }, // Moderate activity
    day22_plus: { min: 8, max: 12 }, // Steady state
  },
  timingSettings: {
    workingHours: { start: "09:00", end: "17:00" },
    timezone: "Asia/Jakarta",
    intervalMinutes: { min: 45, max: 240 }, // Longer intervals
    pauseDays: [0, 6], // Weekends off
  },
};

// Aggressive warming strategy (use with caution)
const aggressiveConfig = {
  dailyMessageSettings: {
    day1_7: { min: 5, max: 8 },
    day8_14: { min: 8, max: 12 },
    day15_21: { min: 12, max: 18 },
    day22_plus: { min: 15, max: 25 },
  },
  timingSettings: {
    workingHours: { start: "08:00", end: "20:00" },
    timezone: "Asia/Jakarta",
    intervalMinutes: { min: 15, max: 120 },
    pauseDays: [], // No pause days
  },
};
```

### Template Best Practices

```javascript
// Natural conversation patterns
const naturalTemplates = [
  {
    name: "Casual Check-in",
    conversationFlow: [
      {
        step: 1,
        message: "Hai, apa kabar?",
        senderType: "initiator",
        receiverType: "responder",
      },
      {
        step: 2,
        message: "Baik, lagi sibuk project nih",
        senderType: "responder",
        receiverType: "initiator",
      },
      {
        step: 3,
        message: "Wah sama dong, deadline minggu depan",
        senderType: "initiator",
        receiverType: "responder",
      },
      {
        step: 4,
        message: "Semangat! Pasti bisa selesai tepat waktu",
        senderType: "responder",
        receiverType: "initiator",
      },
    ],
  },
  {
    name: "Work Discussion",
    conversationFlow: [
      {
        step: 1,
        message: "Meeting tadi gimana?",
        senderType: "initiator",
        receiverType: "responder",
      },
      {
        step: 2,
        message: "Produktif banget, banyak insight baru",
        senderType: "responder",
        receiverType: "initiator",
      },
      {
        step: 3,
        message: "Bagus! Ada action item yang perlu difollow up?",
        senderType: "initiator",
        receiverType: "responder",
      },
      {
        step: 4,
        message: "Ada beberapa, nanti aku kirim summary ya",
        senderType: "responder",
        receiverType: "initiator",
      },
    ],
  },
];
```

### Monitoring and Safety

```javascript
class WarmerSafetyMonitor {
  constructor(warmerManager) {
    this.warmerManager = warmerManager;
    this.alertThresholds = {
      maxDailyMessages: 30,
      maxHourlyMessages: 5,
      minMessageInterval: 10, // seconds
    };
  }

  async checkCampaignSafety(campaignId) {
    const analytics = await this.warmerManager.getCampaignAnalytics(campaignId);
    const alerts = [];

    // Check daily volume
    const recentDays = analytics.data.dailyBreakdown.slice(-7);
    const avgDaily =
      recentDays.reduce((sum, day) => sum + day.messages, 0) /
      recentDays.length;

    if (avgDaily > this.alertThresholds.maxDailyMessages) {
      alerts.push({
        type: "HIGH_VOLUME",
        severity: "warning",
        message: `Average daily messages (${avgDaily.toFixed(
          1
        )}) exceeds safe threshold`,
      });
    }

    // Check device distribution
    const deviceParticipation = analytics.data.deviceParticipation;
    const maxDeviceMessages = Math.max(
      ...deviceParticipation.map((d) => d.messages)
    );
    const minDeviceMessages = Math.min(
      ...deviceParticipation.map((d) => d.messages)
    );

    if (maxDeviceMessages / minDeviceMessages > 3) {
      alerts.push({
        type: "UNEVEN_DISTRIBUTION",
        severity: "info",
        message: "Message distribution between devices is uneven",
      });
    }

    return {
      campaignId,
      safetyScore: this.calculateSafetyScore(analytics.data),
      alerts,
      recommendations:
        alerts.length > 0 ? this.generateSafetyRecommendations(alerts) : [],
    };
  }

  calculateSafetyScore(analytics) {
    let score = 100;

    // Deduct points for high volume
    const avgDaily = analytics.summary.averageMessagesPerDay;
    if (avgDaily > 20) score -= 20;
    else if (avgDaily > 15) score -= 10;

    // Deduct points for uneven distribution
    const deviceCount = analytics.deviceParticipation.length;
    if (deviceCount < 2) score -= 30;

    return Math.max(0, score);
  }

  generateSafetyRecommendations(alerts) {
    const recommendations = [];

    alerts.forEach((alert) => {
      switch (alert.type) {
        case "HIGH_VOLUME":
          recommendations.push("Reduce daily message targets by 20-30%");
          recommendations.push("Increase interval between messages");
          break;
        case "UNEVEN_DISTRIBUTION":
          recommendations.push("Balance message distribution across devices");
          recommendations.push("Check device availability and connectivity");
          break;
      }
    });

    return [...new Set(recommendations)]; // Remove duplicates
  }
}

// Usage
const safetyMonitor = new WarmerSafetyMonitor(warmerManager);
const safetyReport = await safetyMonitor.checkCampaignSafety(1);

if (safetyReport.safetyScore < 70) {
  console.warn("Campaign safety score is low:", safetyReport.safetyScore);
  console.log("Recommendations:", safetyReport.recommendations);
}
```

---

This warmer system documentation provides comprehensive coverage of all warming-related operations. Use these patterns and examples to implement effective and safe account warming strategies in your WhatsApp API integration.
