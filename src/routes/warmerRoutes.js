const express = require("express");
const router = express.Router();
const warmerController = require("../controllers/warmerController");

// Campaign Management Routes
router.post("/campaigns", warmerController.createCampaign);
router.get("/campaigns", warmerController.getCampaigns);
router.get("/campaigns/:campaignId", warmerController.getCampaign);
router.put("/campaigns/:campaignId", warmerController.updateCampaign);
router.delete("/campaigns/:campaignId", warmerController.deleteCampaign);

// Campaign Control Routes
router.post("/campaigns/:campaignId/pause", warmerController.pauseCampaign);
router.post("/campaigns/:campaignId/resume", warmerController.resumeCampaign);
router.post("/campaigns/:campaignId/stop", warmerController.stopCampaign);

// Conversation Template Routes
router.post(
  "/campaigns/:campaignId/templates",
  warmerController.createTemplate
);
router.get("/campaigns/:campaignId/templates", warmerController.getTemplates);
router.get(
  "/campaigns/:campaignId/templates/:templateId",
  warmerController.getTemplate
);
router.put(
  "/campaigns/:campaignId/templates/:templateId",
  warmerController.updateTemplate
);
router.delete(
  "/campaigns/:campaignId/templates/:templateId",
  warmerController.deleteTemplate
);

// Analytics and Logs Routes
router.get("/campaigns/:campaignId/stats", warmerController.getCampaignStats);
router.get("/campaigns/:campaignId/logs", warmerController.getConversationLogs);

// Utility Routes
router.get("/devices", warmerController.getAvailableDevices);
router.get("/templates/defaults", warmerController.getDefaultTemplates);

module.exports = router;
