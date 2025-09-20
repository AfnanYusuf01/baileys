const express = require("express");
const router = express.Router();
const fileController = require("../controllers/fileController");
const messageController = require("../controllers/messageController");
const apiAuth = require("../middleware/apiAuth");

// ============================================
// PUBLIC ROUTES (FOR BROWSER IMAGE LOADING)
// ============================================

// File preview - public access for <img> tags but still secured by file ownership
router.get("/:fileId/preview", fileController.getFilePreview);

// ============================================
// PROTECTED ROUTES (REQUIRE API TOKEN)
// ============================================

// All other routes are protected with API token
router.use(apiAuth);

// ============================================
// FILE STORAGE MANAGEMENT
// ============================================

// Upload and store file for reuse
router.post("/upload", fileController.uploadFile);

// List stored files with filtering
router.get("/", fileController.listFiles);

// Search files by name and description
router.get("/search", fileController.searchFiles);

// ============================================
// FRONTEND INTEGRATION ENDPOINTS
// ============================================

// User dashboard and statistics
router.get("/users/:userId/stats", fileController.getUserFileStats);

// Get files by userId and fileType for messaging interface
router.get("/users/:userId/:fileType", fileController.getFilesByUserAndType);

// Bulk operations for frontend
router.delete("/bulk", fileController.bulkDeleteFiles);

// ============================================
// INDIVIDUAL FILE OPERATIONS
// ============================================

// Get single file info
router.get("/:fileId", fileController.getFile);

// Update file metadata (description, expiry)
router.put("/:fileId", fileController.updateFile);

// Delete stored file
router.delete("/:fileId", fileController.deleteFile);

// Cleanup expired files (admin/cron endpoint)
router.post("/cleanup/expired", fileController.cleanupExpired);

module.exports = router;
