# Frontend File Management API

Complete CRUD API documentation for frontend integration with the WhatsApp file management system.

## Base URL

```
/api/whatsapp/files
```

## Authentication

All endpoints require API authentication via `Authorization` header:

```
Authorization: Bearer YOUR_API_TOKEN
```

---

## 📊 **Dashboard & Analytics Endpoints**

### 1. Get User File Statistics

**Endpoint:** `GET /users/:userId/stats`

**Description:** Get comprehensive file statistics and dashboard data for a user.

**Response:**

```json
{
  "success": true,
  "stats": {
    "totalFiles": 245,
    "totalSize": 52428800,
    "totalUsage": 1250,
    "filesByType": [
      {
        "fileType": "image",
        "count": "150",
        "totalSize": "35651200",
        "totalUsage": "890"
      },
      {
        "fileType": "video",
        "count": "45",
        "totalSize": "15728640",
        "totalUsage": "220"
      }
    ],
    "recentFiles": [
      {
        "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
        "originalName": "product-demo.mp4",
        "fileType": "video",
        "size": 2048576,
        "usageCount": 15,
        "createdAt": "2024-01-15T10:30:00Z"
      }
    ],
    "popularFiles": [
      {
        "id": "a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6",
        "originalName": "logo.png",
        "fileType": "image",
        "usageCount": 89,
        "lastUsed": "2024-01-15T14:22:00Z"
      }
    ]
  }
}
```

### 2. Get User Tags

**Endpoint:** `GET /users/:userId/tags`

**Description:** Get all unique tags used by a user, sorted by usage frequency.

**Response:**

```json
{
  "success": true,
  "tags": [
    {
      "tag": "marketing",
      "count": 45
    },
    {
      "tag": "product",
      "count": 32
    },
    {
      "tag": "social-media",
      "count": 18
    }
  ],
  "totalUniqueTags": 15
}
```

---

## 📁 **File Management CRUD**

### 3. Upload File

**Endpoint:** `POST /upload`

**Content-Type:** `multipart/form-data`

**Body Parameters:**

```javascript
{
  file: File,              // Required: The file to upload
  userId: "string",        // Required: User ID
  deviceId: "string",      // Optional: Device ID
  tags: ["tag1", "tag2"],  // Optional: Array of tags
  description: "string",   // Optional: File description
  expiresIn: 24,          // Optional: Hours until expiration
  isPublic: false         // Optional: Public access (default: false)
}
```

**Response:**

```json
{
  "success": true,
  "message": "File uploaded successfully",
  "file": {
    "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "originalName": "presentation.pdf",
    "fileType": "document",
    "size": 1024768,
    "mimeType": "application/pdf",
    "tags": ["business", "presentation"],
    "description": "Q4 Business Presentation",
    "createdAt": "2024-01-15T10:30:00Z",
    "expiresAt": "2024-01-16T10:30:00Z"
  }
}
```

### 4. List Files

**Endpoint:** `GET /`

**Query Parameters:**

```javascript
{
  userId: "string",         // Optional: Filter by user ID
  deviceId: "string",       // Optional: Filter by device ID
  fileType: "image|video|document|audio", // Optional: Filter by type
  tags: "tag1,tag2",       // Optional: Comma-separated tags
  limit: 50,               // Optional: Results per page (default: 50)
  offset: 0,               // Optional: Pagination offset (default: 0)
  sortBy: "createdAt|size|usageCount", // Optional: Sort field
  sortOrder: "DESC|ASC"    // Optional: Sort direction
}
```

**Response:**

```json
{
  "success": true,
  "files": [
    {
      "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
      "originalName": "product-image.jpg",
      "fileType": "image",
      "size": 245760,
      "mimeType": "image/jpeg",
      "tags": ["product", "marketing"],
      "description": "Main product showcase image",
      "usageCount": 25,
      "isPublic": false,
      "createdAt": "2024-01-15T10:30:00Z",
      "lastUsed": "2024-01-15T14:22:00Z",
      "expiresAt": null
    }
  ],
  "pagination": {
    "total": 245,
    "limit": 50,
    "offset": 0,
    "pages": 5
  }
}
```

### 5. Get Single File

**Endpoint:** `GET /:fileId`

**Response:**

```json
{
  "success": true,
  "file": {
    "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "originalName": "product-demo.mp4",
    "storedName": "a1b2c3d4-e5f6.mp4",
    "fileType": "video",
    "mimeType": "video/mp4",
    "size": 2048576,
    "tags": ["demo", "product"],
    "description": "Product demonstration video",
    "isPublic": false,
    "usageCount": 15,
    "userId": "user-123",
    "deviceId": "device-456",
    "createdAt": "2024-01-15T10:30:00Z",
    "lastUsed": "2024-01-15T14:22:00Z",
    "expiresAt": null,
    "metadata": {
      "uploadedAt": "2024-01-15T10:30:00Z",
      "clientIP": "192.168.1.100"
    }
  }
}
```

### 6. Update File

**Endpoint:** `PUT /:fileId`

**Body:**

```json
{
  "tags": ["updated", "tags"],
  "description": "Updated description",
  "expiresIn": 48,
  "isPublic": true
}
```

**Response:**

```json
{
  "success": true,
  "message": "File updated successfully",
  "file": {
    "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "tags": ["updated", "tags"],
    "description": "Updated description",
    "expiresAt": "2024-01-17T10:30:00Z",
    "isPublic": true
  }
}
```

### 7. Delete File

**Endpoint:** `DELETE /:fileId`

**Response:**

```json
{
  "success": true,
  "message": "File deleted successfully"
}
```

### 8. Search Files

**Endpoint:** `GET /search`

**Query Parameters:**

```javascript
{
  query: "search term",    // Required: Search in name, tags, description
  userId: "string",        // Optional: Filter by user ID
  fileType: "image",       // Optional: Filter by type
  limit: 20               // Optional: Results limit
}
```

---

## 🖼️ **Preview & Media**

### 9. Get File Preview

**Endpoint:** `GET /:fileId/preview`

**Query Parameters:**

```javascript
{
  userId: "string"; // Optional: User ID for access control
}
```

**Response:**

- For images: Returns the actual image file with proper headers
- For other files: Returns file metadata with icon

```json
{
  "success": true,
  "file": {
    "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "originalName": "document.pdf",
    "fileType": "document",
    "mimeType": "application/pdf",
    "size": 1024768,
    "icon": "📕"
  }
}
```

---

## 🔄 **Bulk Operations**

### 10. Bulk Delete Files

**Endpoint:** `DELETE /bulk`

**Body:**

```json
{
  "userId": "user-123",
  "fileIds": [
    "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6"
  ]
}
```

**Response:**

```json
{
  "success": true,
  "message": "Successfully deleted 2 files",
  "deletedCount": 2,
  "errors": [
    {
      "fileId": "invalid-id",
      "fileName": "missing-file.jpg",
      "error": "File not found"
    }
  ]
}
```

### 11. Bulk Update Tags

**Endpoint:** `PUT /bulk/tags`

**Body:**

```json
{
  "userId": "user-123",
  "fileIds": [
    "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6"
  ],
  "tags": ["new-tag", "updated"],
  "action": "add" // "add", "remove", or "replace"
}
```

**Response:**

```json
{
  "success": true,
  "message": "Successfully updated tags for 2 files",
  "updatedCount": 2
}
```

---

## 📱 **WhatsApp Integration**

### 12. Send Stored File

**Endpoint:** `POST /send/image` | `/send/video` | `/send/document`

**Body:**

```json
{
  "fileId": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
  "to": "1234567890@c.us",
  "caption": "Check out this image!",
  "deviceId": "device-123"
}
```

### 13. Send File from URL

**Endpoint:** `POST /send/image/url`

**Body:**

```json
{
  "imageUrl": "https://example.com/image.jpg",
  "to": "1234567890@c.us",
  "caption": "Image from URL",
  "deviceId": "device-123"
}
```

---

## 🚀 **Frontend Integration Examples**

### React Hook Example

```javascript
const useFileManager = (userId) => {
  const [files, setFiles] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(false);

  const uploadFile = async (file, metadata) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", userId);
    formData.append("tags", JSON.stringify(metadata.tags));
    formData.append("description", metadata.description);

    const response = await fetch("/api/whatsapp/files/upload", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    return response.json();
  };

  const getStats = async () => {
    const response = await fetch(`/api/whatsapp/files/users/${userId}/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    setStats(data.stats);
  };

  const listFiles = async (filters = {}) => {
    const params = new URLSearchParams({ userId, ...filters });
    const response = await fetch(`/api/whatsapp/files?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    setFiles(data.files);
  };

  return { files, stats, uploadFile, getStats, listFiles, loading };
};
```

### File Management Dashboard Components

```javascript
// File Grid Component
const FileGrid = ({ files, onSelect, selectedFiles }) => {
  return (
    <div className="grid grid-cols-4 gap-4">
      {files.map((file) => (
        <FileCard
          key={file.id}
          file={file}
          isSelected={selectedFiles.includes(file.id)}
          onSelect={() => onSelect(file.id)}
        />
      ))}
    </div>
  );
};

// File Upload Component with Drag & Drop
const FileUploader = ({ userId, onUpload }) => {
  const [dragActive, setDragActive] = useState(false);

  const handleUpload = async (files) => {
    for (const file of files) {
      await uploadFile(file, {
        tags: ["uploaded", new Date().toISOString().split("T")[0]],
        description: `Uploaded ${file.name}`,
      });
    }
    onUpload(); // Refresh file list
  };

  return (
    <div
      className={`upload-zone ${dragActive ? "active" : ""}`}
      onDragEnter={() => setDragActive(true)}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleUpload}
    >
      Drag files here or click to browse
    </div>
  );
};
```

## 🔒 **Security Notes**

1. **User Isolation:** All endpoints automatically filter by `userId` to ensure users can only access their own files
2. **File Access Control:** Files are user-scoped and device-scoped where applicable
3. **API Authentication:** All endpoints require valid API tokens
4. **File Validation:** Only approved MIME types are allowed for upload
5. **Expiration Handling:** Expired files are automatically excluded from results

## 📈 **Best Practices**

1. **Pagination:** Always use pagination for file listings to improve performance
2. **Bulk Operations:** Use bulk endpoints for multiple file operations
3. **Caching:** Cache file previews and stats on the frontend
4. **Tags:** Use consistent tag naming conventions for better organization
5. **Error Handling:** Always check the `success` field in responses
6. **File Cleanup:** Set appropriate expiration times to manage storage costs

This comprehensive API provides everything your frontend needs for complete file management functionality!
