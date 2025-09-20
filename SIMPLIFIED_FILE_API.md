# Simplified File Management API

Clean and simple file management API for frontend integration - Upload, List, Delete, and Send files.

## Base URL

```
/api/whatsapp/files
```

## Authentication

All endpoints require API authentication:

```
Authorization: Bearer YOUR_API_TOKEN
```

---

## 📊 **Dashboard**

### Get User File Statistics

**Endpoint:** `GET /users/:userId/stats`

**Description:** Get file overview and statistics for a user.

**Response:**

```json
{
  "success": true,
  "stats": {
    "totalFiles": 25,
    "totalSize": 52428800,
    "totalUsage": 150,
    "filesByType": [
      {
        "fileType": "image",
        "count": "15",
        "totalSize": "25651200",
        "totalUsage": "90"
      },
      {
        "fileType": "video",
        "count": "8",
        "totalSize": "20728640",
        "totalUsage": "45"
      },
      {
        "fileType": "document",
        "count": "2",
        "totalSize": "6048768",
        "totalUsage": "15"
      }
    ],
    "recentFiles": [
      {
        "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
        "originalName": "product-demo.mp4",
        "fileType": "video",
        "size": 2048576,
        "usageCount": 5,
        "createdAt": "2024-01-15T10:30:00Z"
      }
    ],
    "popularFiles": [
      {
        "id": "a1b2c3d4-e5f6-g7h8-i9j0-k1l2m3n4o5p6",
        "originalName": "company-logo.png",
        "fileType": "image",
        "usageCount": 25,
        "lastUsed": "2024-01-15T14:22:00Z"
      }
    ]
  }
}
```

---

## 📁 **File Management**

### 1. Upload File

**Endpoint:** `POST /upload`

**Content-Type:** `multipart/form-data`

**Body Parameters:**

```javascript
{
  file: File,              // Required: The file to upload
  userId: "string",        // Required: User ID
  description: "string",   // Optional: File description
  expiresIn: 24           // Optional: Hours until expiration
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
    "description": "Q4 Business Presentation",
    "createdAt": "2024-01-15T10:30:00Z",
    "expiresAt": "2024-01-16T10:30:00Z"
  }
}
```

### 2. List Files

**Endpoint:** `GET /`

**Query Parameters:**

```javascript
{
  userId: "string",         // Required: User ID to filter files
  fileType: "image|video|document|audio", // Optional: Filter by type
  limit: 50,               // Optional: Results per page (default: 50)
  offset: 0,               // Optional: Pagination offset (default: 0)
  sortBy: "createdAt",     // Optional: Sort field (createdAt|size|usageCount)
  sortOrder: "DESC"        // Optional: Sort direction (DESC|ASC)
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
      "description": "Main product showcase image",
      "usageCount": 25,
      "createdAt": "2024-01-15T10:30:00Z",
      "lastUsed": "2024-01-15T14:22:00Z",
      "expiresAt": null
    }
  ],
  "pagination": {
    "total": 25,
    "limit": 50,
    "offset": 0,
    "hasMore": false
  }
}
```

### 3. Get Single File

**Endpoint:** `GET /:fileId`

**Query Parameters:**

```javascript
{
  userId: "string"; // Optional: User ID for access control
}
```

**Response:**

```json
{
  "success": true,
  "file": {
    "id": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
    "originalName": "product-demo.mp4",
    "fileType": "video",
    "mimeType": "video/mp4",
    "size": 2048576,
    "description": "Product demonstration video",
    "usageCount": 15,
    "createdAt": "2024-01-15T10:30:00Z",
    "lastUsed": "2024-01-15T14:22:00Z",
    "expiresAt": null
  }
}
```

### 4. Update File

**Endpoint:** `PUT /:fileId`

**Body:**

```json
{
  "userId": "user-123",
  "description": "Updated description",
  "expiresIn": 48
}
```

**Response:**

```json
{
  "success": true,
  "message": "File updated successfully"
}
```

### 5. Delete File

**Endpoint:** `DELETE /:fileId`

**Body:**

```json
{
  "userId": "user-123"
}
```

**Response:**

```json
{
  "success": true,
  "message": "File deleted successfully"
}
```

### 6. Search Files

**Endpoint:** `GET /search`

**Query Parameters:**

```javascript
{
  query: "search term",    // Required: Search in filename and description
  userId: "string",        // Required: User ID
  fileType: "image",       // Optional: Filter by type
  limit: 20               // Optional: Results limit
}
```

---

## 🖼️ **File Preview**

### Get File Preview

**Endpoint:** `GET /:fileId/preview`

**Query Parameters:**

```javascript
{
  userId: "string"; // Optional: User ID for access control
}
```

**Response:**

- **For images**: Returns the actual image file with proper headers
- **For other files**: Returns file metadata with icon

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

### Bulk Delete Files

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
  "errors": []
}
```

---

## 📱 **WhatsApp Sending**

### Send Stored File

**Endpoints:**

- `POST /send/image`
- `POST /send/video`
- `POST /send/document`

**Body:**

```json
{
  "fileId": "f7a8b9c0-d1e2-f3g4-h5i6-j7k8l9m0n1o2",
  "to": "1234567890@c.us",
  "caption": "Check out this image!",
  "deviceId": "device-123"
}
```

**Response:**

```json
{
  "success": true,
  "message": "File sent successfully",
  "messageId": "msg-xyz-123"
}
```

### Send File from URL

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

### React Hook for File Management

```javascript
const useFileManager = (userId) => {
  const [files, setFiles] = useState([]);
  const [stats, setStats] = useState(null);
  const [selectedFiles, setSelectedFiles] = useState([]);

  // Upload file
  const uploadFile = async (file, description) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("userId", userId);
    if (description) formData.append("description", description);

    const response = await fetch("/api/whatsapp/files/upload", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });

    const result = await response.json();
    if (result.success) {
      await loadFiles(); // Refresh list
    }
    return result;
  };

  // Load user files
  const loadFiles = async (filters = {}) => {
    const params = new URLSearchParams({ userId, ...filters });
    const response = await fetch(`/api/whatsapp/files?${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    setFiles(data.files || []);
    return data;
  };

  // Delete single file
  const deleteFile = async (fileId) => {
    const response = await fetch(`/api/whatsapp/files/${fileId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId }),
    });

    const result = await response.json();
    if (result.success) {
      await loadFiles(); // Refresh list
    }
    return result;
  };

  // Delete multiple files
  const deleteFiles = async (fileIds) => {
    const response = await fetch("/api/whatsapp/files/bulk", {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ userId, fileIds }),
    });

    const result = await response.json();
    if (result.success) {
      await loadFiles(); // Refresh list
      setSelectedFiles([]); // Clear selection
    }
    return result;
  };

  // Send file via WhatsApp
  const sendFile = async (fileId, to, caption, fileType = "image") => {
    const response = await fetch(`/api/whatsapp/files/send/${fileType}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        fileId,
        to,
        caption,
        deviceId: "your-device-id",
      }),
    });

    return response.json();
  };

  // Get user stats
  const loadStats = async () => {
    const response = await fetch(`/api/whatsapp/files/users/${userId}/stats`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await response.json();
    setStats(data.stats);
    return data;
  };

  return {
    files,
    stats,
    selectedFiles,
    setSelectedFiles,
    uploadFile,
    loadFiles,
    deleteFile,
    deleteFiles,
    sendFile,
    loadStats,
  };
};
```

### Simple File Management Component

```javascript
const FileManager = ({ userId }) => {
  const {
    files,
    selectedFiles,
    setSelectedFiles,
    uploadFile,
    loadFiles,
    deleteFiles,
    sendFile,
  } = useFileManager(userId);

  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    loadFiles();
  }, [userId]);

  const handleUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setUploading(true);
    try {
      await uploadFile(file, `Uploaded ${file.name}`);
    } finally {
      setUploading(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedFiles.length === 0) return;

    if (confirm(`Delete ${selectedFiles.length} files?`)) {
      await deleteFiles(selectedFiles);
    }
  };

  const handleSend = async (fileId, fileType) => {
    const to = prompt("Enter phone number (with country code):");
    const caption = prompt("Enter caption (optional):");

    if (to) {
      await sendFile(fileId, to, caption, fileType);
      alert("File sent successfully!");
    }
  };

  return (
    <div className="file-manager">
      {/* Upload Section */}
      <div className="upload-section">
        <input
          type="file"
          onChange={handleUpload}
          disabled={uploading}
          accept="image/*,video/*,.pdf,.doc,.docx"
        />
        {uploading && <span>Uploading...</span>}
      </div>

      {/* Bulk Actions */}
      {selectedFiles.length > 0 && (
        <div className="bulk-actions">
          <button onClick={handleBulkDelete}>
            Delete Selected ({selectedFiles.length})
          </button>
        </div>
      )}

      {/* File Grid */}
      <div className="file-grid">
        {files.map((file) => (
          <div key={file.id} className="file-card">
            <input
              type="checkbox"
              checked={selectedFiles.includes(file.id)}
              onChange={(e) => {
                if (e.target.checked) {
                  setSelectedFiles([...selectedFiles, file.id]);
                } else {
                  setSelectedFiles(
                    selectedFiles.filter((id) => id !== file.id)
                  );
                }
              }}
            />

            <img
              src={`/api/whatsapp/files/${file.id}/preview`}
              alt={file.originalName}
              onError={(e) => {
                e.target.src = "/default-file-icon.png";
              }}
            />

            <div className="file-info">
              <h4>{file.originalName}</h4>
              <p>
                {file.fileType} • {(file.size / 1024).toFixed(1)}KB
              </p>
              <p>Used {file.usageCount} times</p>
            </div>

            <div className="file-actions">
              <button onClick={() => handleSend(file.id, file.fileType)}>
                📱 Send
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
```

## 🎯 **Perfect for Your SaaS**

This simplified API gives you exactly what you need:

1. **📁 File List** - Clean file listing with pagination
2. **⬆️ Upload** - Simple drag & drop file upload
3. **🗑️ Delete** - Single and bulk file deletion
4. **📱 Send** - Direct WhatsApp integration for sending files
5. **📊 Dashboard** - Basic statistics and recent files
6. **🔍 Preview** - Image thumbnails and file icons

No tags, no complexity - just the essential file management features your frontend needs!
