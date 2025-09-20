# Hybrid File System Implementation Guide

This guide explains how to use the new hybrid file system that supports both memory-based and storage-based file handling for your WhatsApp gateway service.

## Overview

Your WhatsApp service now supports three methods for sending media files:

1. **Memory-based** (existing) - Upload and send in one request
2. **Storage-based** (new) - Upload once, send multiple times using file IDs
3. **URL-based** (new) - Send files directly from URLs

## API Endpoints

### File Storage Management

#### Upload File for Storage

```bash
POST /api/whatsapp/files/upload
```

**Parameters:**

- `file` (multipart) - The file to upload
- `userId` (string) - User ID who owns the file
- `deviceId` (optional) - Associate with specific device
- `tags` (array) - Tags for categorization
- `description` (optional) - File description
- `expiresIn` (optional) - Hours until expiration
- `isPublic` (boolean) - Whether file is publicly accessible

**Example:**

```bash
curl -X POST http://localhost:3000/api/whatsapp/files/upload \
  -H "Authorization: Bearer your-api-token" \
  -F "file=@image.jpg" \
  -F "userId=user123" \
  -F "tags=[\"campaign\", \"product\"]" \
  -F "description=Product showcase image" \
  -F "expiresIn=24"
```

**Response:**

```json
{
  "success": true,
  "message": "File uploaded successfully",
  "file": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "originalName": "image.jpg",
    "fileType": "image",
    "size": 245760,
    "mimeType": "image/jpeg",
    "tags": ["campaign", "product"],
    "description": "Product showcase image",
    "createdAt": "2024-01-15T10:30:00Z",
    "expiresAt": "2024-01-16T10:30:00Z"
  }
}
```

#### List Stored Files

```bash
GET /api/whatsapp/files?userId=user123&fileType=image&limit=20
```

#### Get File Info

```bash
GET /api/whatsapp/files/550e8400-e29b-41d4-a716-446655440000?userId=user123
```

#### Search Files by Tags

```bash
GET /api/whatsapp/files/search?userId=user123&tags=campaign,product&query=showcase
```

#### Delete File

```bash
DELETE /api/whatsapp/files/550e8400-e29b-41d4-a716-446655440000
```

### Sending Messages with Stored Files

#### Send Image Using File ID

```bash
POST /api/whatsapp/files/send/image
```

**Parameters:**

- `sessionId` (string) - WhatsApp session ID
- `recipient` (string) - Phone number
- `fileId` (string) - Stored file ID
- `caption` (optional) - Image caption

**Example:**

```bash
curl -X POST http://localhost:3000/api/whatsapp/files/send/image \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "user_123_device_main_1234567890",
    "recipient": "6281234567890",
    "fileId": "550e8400-e29b-41d4-a716-446655440000",
    "caption": "Check out our new product!"
  }'
```

**Response:**

```json
{
  "success": true,
  "message": "Image sent successfully",
  "file": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "originalName": "image.jpg",
    "usageCount": 5
  }
}
```

#### Send Video Using File ID

```bash
POST /api/whatsapp/files/send/video
```

#### Send Document Using File ID

```bash
POST /api/whatsapp/files/send/document
```

### Sending Messages from URLs

#### Send Image from URL

```bash
POST /api/whatsapp/files/send/image/url
```

**Parameters:**

- `sessionId` (string) - WhatsApp session ID
- `recipient` (string) - Phone number
- `imageUrl` (string) - URL to image file
- `caption` (optional) - Image caption

**Example:**

```bash
curl -X POST http://localhost:3000/api/whatsapp/files/send/image/url \
  -H "Authorization: Bearer your-api-token" \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "user_123_device_main_1234567890",
    "recipient": "6281234567890",
    "imageUrl": "https://example.com/images/product.jpg",
    "caption": "Product from our website"
  }'
```

## Usage Examples

### Frontend JavaScript

#### Upload and Store File

```javascript
async function uploadFile(file, userId, tags = []) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("userId", userId);
  formData.append("tags", JSON.stringify(tags));

  const response = await fetch("/api/whatsapp/files/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
    },
    body: formData,
  });

  return await response.json();
}

// Send to multiple recipients using stored file
async function sendToMultiple(fileId, recipients, sessionId) {
  for (const recipient of recipients) {
    await fetch("/api/whatsapp/files/send/image", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sessionId,
        recipient,
        fileId,
        caption: "Bulk message with stored file",
      }),
    });
  }
}
```

#### Send from Frontend Server File

```javascript
// If your frontend is on a different server, you can reference files by URL
async function sendImageFromFrontendServer(imageUrl, sessionId, recipient) {
  const response = await fetch("/api/whatsapp/files/send/image/url", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      sessionId,
      recipient,
      imageUrl,
      caption: "Image from frontend server",
    }),
  });

  return await response.json();
}
```

### Campaign Usage

#### Upload Campaign Assets

```javascript
// Upload assets for a marketing campaign
const logoFile = await uploadFile(logoImage, "user123", [
  "campaign",
  "logo",
  "branding",
]);
const brochureFile = await uploadFile(brochurePdf, "user123", [
  "campaign",
  "brochure",
  "product",
]);

// Store file IDs for campaign
const campaignAssets = {
  logo: logoFile.file.id,
  brochure: brochureFile.file.id,
};
```

#### Send Campaign Messages

```javascript
// Send to customer list using stored assets
for (const customer of customerList) {
  // Send logo
  await sendStoredFile(
    campaignAssets.logo,
    customer.phone,
    sessionId,
    "Welcome to our campaign!"
  );

  // Send brochure
  await sendStoredFile(
    campaignAssets.brochure,
    customer.phone,
    sessionId,
    "Product details"
  );
}
```

### Warmer Campaign Integration

#### Pre-upload Conversation Assets

```javascript
// Upload images for natural conversation flow
const assets = await Promise.all([
  uploadFile(productImage1, "user123", ["warmer", "product", "conversation"]),
  uploadFile(productImage2, "user123", ["warmer", "product", "conversation"]),
  uploadFile(testimonialImage, "user123", [
    "warmer",
    "testimonial",
    "social-proof",
  ]),
]);

// Use in warmer conversation templates
const conversationTemplate = {
  steps: [
    { type: "text", content: "Hi! How are you today?" },
    {
      type: "image",
      fileId: assets[0].file.id,
      caption: "Check out this product!",
    },
    { type: "text", content: "What do you think?" },
    {
      type: "image",
      fileId: assets[2].file.id,
      caption: "Here's what others say...",
    },
  ],
};
```

## File Management Best Practices

### Tagging Strategy

```javascript
// Use consistent tagging for easy retrieval
const tagExamples = [
  ["campaign", "product", "automotive"], // Campaign-specific
  ["warmer", "conversation", "step-1"], // Warmer sequence
  ["template", "business", "real-estate"], // Business templates
  ["seasonal", "christmas", "promotion"], // Seasonal content
  ["urgent", "temp"], // Temporary files
];
```

### Expiration Management

```javascript
// Set appropriate expiration times
const expirationExamples = {
  permanent: null, // No expiration
  campaign: 24 * 7, // 1 week
  temporary: 24, // 1 day
  warmer: 24 * 30, // 1 month
};
```

### File Organization

```bash
# Physical file structure (automatic)
uploads/
├── 2024/01/15/
│   ├── 550e8400-e29b-41d4-a716-446655440000.jpg
│   ├── 660f9500-f39c-52e5-b827-557766551111.pdf
│   └── 770fa600-04ad-63f6-c938-668877662222.mp4
└── 2024/01/16/
    └── 880fb700-15be-74g7-da49-779988773333.png
```

## Performance Considerations

### When to Use Each Method

**Memory-based (existing)**:

- One-time sends
- Small files
- Testing
- Quick messages

**Storage-based (new)**:

- Campaign materials
- Frequently reused files
- Large files sent to multiple recipients
- Warmer conversation assets

**URL-based (new)**:

- Files hosted on CDN
- Frontend server integration
- Dynamic content
- External resources

### File Size Limits

- **Images**: 10MB
- **Videos**: 100MB
- **Documents**: 100MB
- **Audio**: 100MB

### Storage Cleanup

Files are automatically cleaned up based on:

- Expiration date (if set)
- Daily cleanup job at 2 AM
- Manual cleanup via API

## Migration from Memory-Only

Your existing endpoints continue to work:

- `POST /api/whatsapp/send/image` (memory-based)
- `POST /api/whatsapp/send/video` (memory-based)
- `POST /api/whatsapp/send/document` (memory-based)

New endpoints provide additional functionality:

- `POST /api/whatsapp/files/send/image` (storage-based)
- `POST /api/whatsapp/files/send/video` (storage-based)
- `POST /api/whatsapp/files/send/document` (storage-based)
- `POST /api/whatsapp/files/send/image/url` (URL-based)

## Error Handling

### Common Error Codes

- `400` - Bad request (missing parameters, invalid file type)
- `404` - File not found or access denied
- `410` - File has expired
- `413` - File too large
- `429` - Rate limit exceeded
- `500` - Server error

### Example Error Response

```json
{
  "success": false,
  "error": "File has expired"
}
```

## Security Considerations

1. **Access Control**: Files are user-scoped (userId required)
2. **File Validation**: MIME type and size validation
3. **Expiration**: Automatic cleanup of expired files
4. **Path Security**: Files stored with UUID names
5. **API Authentication**: All endpoints require API token

This hybrid system gives you the flexibility to choose the best approach for each use case while maintaining backward compatibility with your existing implementation.
