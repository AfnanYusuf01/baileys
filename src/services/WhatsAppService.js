const {
  default: makeWASocket,
  DisconnectReason,
  fetchLatestBaileysVersion,
} = require("@whiskeysockets/baileys");
const WebSocket = require("ws");
const config = require("../config/config");
const {
  Message,
  ContactData,
  Contact,
  Chat,
  Device,
  AuthData,
  sequelize,
} = require("../models");
const AIService = require("./AIService");
const { Op } = require("sequelize");
const { usePostgreSQLAuthState } = require("postgres-baileys");
const P = require("pino");
const { getJakartaTime, toJakartaTime } = require("../utils/timeHelper");
const { getMimeType } = require("../utils/mimeHelper");

class WhatsAppService {
  constructor() {
    this.sessions = new Map();
    this.qrCodeCallbacks = new Map();
    this.authStates = new Map();
    this.wsClients = new Map(); // Initialize WebSocket clients map
    this.stores = new Map(); // Initialize Baileys data stores
    this.io = null;
    this.reconnectAttempts = new Map();
    this.reconnectTimers = new Map();
    this.intentionalDisconnects = new Map();
    this.qrAttempts = new Map(); // Track QR generation attempts
    this.qrTimeouts = new Map(); // Track QR timeout timers
    this.aiService = new AIService();
    this.maxQRAttempts = 3; // Define max QR attempts as instance variable

    // Start periodic memory cleanup
    this.startMemoryCleanup();
  }

  /**
   * Ensure the auth_data table exists using the AuthData model
   */
  async ensureAuthDataTable() {
    try {
      // Sync the AuthData model to ensure table exists
      await AuthData.sync({ alter: false });
      console.log("[AUTH-DATA] ✅ AuthData model synced successfully");
    } catch (error) {
      console.error(
        "[AUTH-DATA] ❌ Failed to sync AuthData model:",
        error.message
      );
      throw error;
    }
  }

  /**
   * Helper function to get the appropriate auth state based on database configuration
   */
  async getAuthState(sessionId) {
    // Ensure auth_data table exists before using postgres-baileys
    await this.ensureAuthDataTable();

    // Use PostgreSQL auth state
    console.log(`Using PostgreSQL auth state for session ${sessionId}`);
    return await usePostgreSQLAuthState(
      {
        connectionString: config.database.url,
      },
      sessionId
    );
  }

  async init() {
    try {
      // Ensure auth_data table exists before doing anything else
      await this.ensureAuthDataTable();

      // Clean up old pending sessions first
      console.log("Cleaning up old pending sessions...");
      const now = getJakartaTime();
      const thirtyMinutesAgo = new Date(now.getTime() - 30 * 60 * 1000);

      console.log("Current Jakarta time:", now.toISOString());
      console.log(
        "Cleaning sessions older than:",
        thirtyMinutesAgo.toISOString()
      );

      // First, fix any future dates
      const [fixedFutureDates] = await Device.update(
        {
          lastConnection: now,
          lastError:
            "Fixed invalid future timestamp (normalized to Jakarta time)",
        },
        {
          where: {
            status: "pending",
            lastConnection: {
              [Op.gt]: now, // Find any dates in the future
            },
          },
        }
      );

      if (fixedFutureDates > 0) {
        console.log(`Fixed ${fixedFutureDates} devices with future timestamps`);
      }

      // Now clean up old pending sessions
      const [updatedCount] = await Device.update(
        {
          status: "logged_out",
          lastError: "Session expired (Jakarta time)",
          lastConnection: now,
        },
        {
          where: {
            status: "pending",
            lastConnection: {
              [Op.lt]: thirtyMinutesAgo,
              [Op.lte]: now, // Ensure we're not catching any remaining future dates
            },
          },
        }
      );
      console.log(`Cleaned up ${updatedCount} old pending sessions`);

      // Log current pending sessions for debugging
      const pendingSessions = await Device.findAll({
        where: {
          status: "pending",
        },
        attributes: ["sessionId", "lastConnection", "lastError"],
      });

      console.log(
        "Remaining pending sessions:",
        pendingSessions.map((session) => ({
          sessionId: session.sessionId,
          lastConnection: toJakartaTime(session.lastConnection),
          lastError: session.lastError,
        }))
      );

      // Get all devices from database that should be active
      console.log("[INIT] Looking for devices to auto-reconnect...");
      const devices = await Device.findAll({
        where: {
          status: {
            [Op.in]: ["connected"], // Only restore previously connected sessions
          },
        },
      });

      console.log(
        `[INIT] Found ${devices.length} connected devices to restore`
      );

      // Also log all devices for debugging
      const allDevices = await Device.findAll({
        attributes: ["sessionId", "status", "lastConnection"],
      });
      console.log(
        `[INIT] All devices in database:`,
        allDevices.map((d) => ({
          sessionId: d.sessionId,
          status: d.status,
          lastConnection: d.lastConnection,
        }))
      );

      // Initialize sessions for each device
      for (const device of devices) {
        try {
          console.log(
            `[AUTO-RECONNECT] Processing device ${device.sessionId} with status: ${device.status}`
          );

          if (device.status === "connected") {
            // For previously connected sessions, force a relogin to ensure proper reconnection
            console.log(
              `[AUTO-RECONNECT] Force relogin for previously connected session: ${device.sessionId}`
            );
            await this.reloginSession(device.sessionId);
          } else {
            // For other statuses, try normal restoration
            console.log(
              `[AUTO-RECONNECT] Restore session: ${device.sessionId}`
            );
            await this.restoreSession(device.sessionId, device);
          }
        } catch (error) {
          console.error(
            `Failed to restore session ${device.sessionId}:`,
            error
          );
          // Update device status to error
          await device.update({
            status: "error",
            lastError: error.message,
            lastConnection: now,
          });
        }
      }

      this.setupWebSocket();
    } catch (error) {
      console.error("Failed to initialize WhatsAppService:", error);
    }
  }

  async restoreSession(sessionId, device = null) {
    try {
      // Get auth state using the helper function
      const { state, saveCreds, removeCreds } = await this.getAuthState(
        sessionId
      );

      const { version, isLatest } = await fetchLatestBaileysVersion();
      console.log(`using WA v${version.join(".")}, isLatest: ${isLatest}`);

      // Update device status to connecting
      if (device) {
        await device.update({
          status: "connecting",
          lastError: null,
          lastConnection: getJakartaTime(),
        });
        this.broadcastSessionUpdate(sessionId, "connecting");
      }

      // Create Baileys data store for this session
      const store = this.createDataStore(sessionId);
      console.log(
        `[BAILEYS-STORE] Created store for ${sessionId}, binding to socket events`
      );

      const sock = makeWASocket({
        printQRInTerminal: false,
        auth: state,
        defaultQueryTimeoutMs: undefined,
        connectTimeoutMs: 30000, // 30 second timeout
        retryRequestDelayMs: 2000,
        version, // Add version to ensure compatibility
        syncFullHistory: true, // Enable full history sync to get all contacts/chats
      });

      // Bind the store to listen to socket events
      console.log(
        `[BAILEYS-STORE] Binding store to socket events for ${sessionId}`
      );
      store.bind(sock.ev);
      console.log(
        `[BAILEYS-STORE] Store successfully bound to socket for ${sessionId}`
      );

      // Set up event handlers
      this.setupSessionHandlers(sock, sessionId, saveCreds);

      // Store the session
      this.sessions.set(sessionId, sock);

      // Update or create device record
      if (!device) {
        const parts = sessionId.split("_");
        if (parts.length >= 5) {
          device = await Device.findOne({ where: { sessionId } });
          if (!device) {
            device = await Device.create({
              userId: parts[1],
              sessionId,
              alias: parts[3],
              status: "connecting",
              lastConnection: getJakartaTime(),
            });
            this.broadcastSessionUpdate(sessionId, "connecting");
          }
        }
      }

      return true;
    } catch (error) {
      console.error(`Failed to restore session ${sessionId}:`, error);

      // Detailed error handling
      let status = "error";
      let errorMessage = error.message;

      if (error.message.includes("auth")) {
        status = "auth_failed";
        errorMessage = "Authentication failed";
      }

      if (device) {
        await device.update({
          status,
          lastError: errorMessage,
          lastConnection: getJakartaTime(),
        });
        this.broadcastSessionUpdate(sessionId, status, {
          error: errorMessage,
        });
      }

      // Clean up any partial session
      await this.cleanupFailedSession(sessionId);
      return false;
    }
  }

  async cleanupFailedSession(sessionId) {
    try {
      // Remove from memory
      this.sessions.delete(sessionId);
      this.qrCodeCallbacks.delete(sessionId);

      // Clean up QR tracking - but preserve if it was a final timeout
      const qrAttempts = this.qrAttempts.get(sessionId) || 0;

      if (qrAttempts >= this.maxQRAttempts) {
        console.log(
          `[CLEANUP] Preserving QR timeout state for ${sessionId} (${qrAttempts}/${this.maxQRAttempts})`
        );
        // Don't delete QR attempts - keep the "failed" state
        // Mark as permanently failed to prevent auto-restart
        this.intentionalDisconnects.set(sessionId, true);
      } else {
        // Only clear if not a final timeout
        this.qrAttempts.delete(sessionId);
      }

      this.clearQRTimeout(sessionId);

      // Close any WebSocket connections
      const ws = this.wsClients.get(sessionId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.close();
      }
      this.wsClients.delete(sessionId);

      // Clear auth data safely
      try {
        const authState = await this.getAuthState(sessionId);
        if (authState && typeof authState.removeCreds === "function") {
          await authState.removeCreds();
          console.log(
            `Auth credentials removed for failed session ${sessionId}`
          );
        } else {
          console.warn(
            `No removeCreds function available for failed session ${sessionId}`
          );
        }
      } catch (authError) {
        console.warn(
          `Failed to remove auth credentials for failed session ${sessionId}:`,
          authError.message
        );
        // Don't throw - continue with cleanup
      }
    } catch (error) {
      console.error(`Error cleaning up failed session ${sessionId}:`, error);
    }
  }

  broadcastSessionUpdate(sessionId, status, additionalData = {}) {
    try {
      const ws = this.wsClients.get(sessionId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        const now = getJakartaTime();
        const message = JSON.stringify({
          type: "session_update",
          sessionId,
          status,
          timestamp: now.toISOString(),
          ...additionalData,
        });

        console.log(`Broadcasting session update for ${sessionId}:`, {
          status,
          timestamp: now.toISOString(),
          ...additionalData,
        });

        ws.send(message, (error) => {
          if (error) {
            console.error(`Error broadcasting to session ${sessionId}:`, error);
            // Clean up dead connection
            this.wsClients.delete(sessionId);
          }
        });
      } else {
        console.log(
          `No active WebSocket for session ${sessionId} (status: ${status})`
        );
      }
    } catch (error) {
      console.error(`Error in broadcastSessionUpdate for ${sessionId}:`, error);
    }
  }

  async validateSession(sessionId) {
    if (!sessionId) {
      return { valid: false, error: "Session ID is required" };
    }

    try {
      // Check database first
      const device = await Device.findOne({
        where: { sessionId },
      });

      // Get in-memory session
      let session = this.sessions.get(sessionId);

      if (!device && !session) {
        return { valid: false, error: "Session not found" };
      }

      // If device exists but no active session, try to restore
      if (device && !session) {
        // Check if session is in QR timeout state - don't restore if it is
        const qrAttempts = this.qrAttempts.get(sessionId) || 0;

        if (qrAttempts >= this.maxQRAttempts) {
          console.log(
            `[VALIDATE] Refusing to restore session ${sessionId} - already at max QR attempts (${qrAttempts}/${this.maxQRAttempts})`
          );
          return {
            valid: false,
            error: "Session in QR timeout state",
            status: "qr_timeout",
            device,
          };
        }

        try {
          const restored = await this.restoreSession(sessionId, device);
          if (restored) {
            session = this.sessions.get(sessionId);
          } else {
            return {
              valid: false,
              error: "Failed to restore session",
              status: device.status,
              device,
            };
          }
        } catch (restoreError) {
          console.error(`Error restoring session ${sessionId}:`, restoreError);
          return {
            valid: false,
            error: "Failed to restore session: " + restoreError.message,
            status: device.status,
            device,
          };
        }
      }

      // If session exists but no device record, create one
      if (session && !device) {
        const parts = sessionId.split("_");
        if (parts.length >= 5) {
          try {
            const newDevice = await Device.create({
              userId: parts[1],
              sessionId,
              alias: parts[3],
              status: "pending",
              lastConnection: getJakartaTime(),
            });
            return {
              valid: true,
              device: newDevice,
              session,
              status: "pending",
            };
          } catch (createError) {
            console.error(
              `Error creating device record for ${sessionId}:`,
              createError
            );
            return {
              valid: false,
              error: "Failed to create device record",
              session,
            };
          }
        } else {
          return {
            valid: false,
            error: "Invalid session ID format",
            session,
          };
        }
      }

      return {
        valid: true,
        device,
        session,
        status: device ? device.status : "unknown",
      };
    } catch (error) {
      console.error(`Error validating session ${sessionId}:`, error);
      return {
        valid: false,
        error: `Session validation failed: ${error.message}`,
        errorDetails: error.stack,
      };
    }
  }

  async getSessionWithStatus(sessionId) {
    try {
      const validation = await this.validateSession(sessionId);

      if (!validation.valid) {
        return {
          valid: false,
          status: validation.status || "error",
          error: validation.error || "Unknown error",
          session: null,
          device: validation.device || null,
        };
      }

      return {
        valid: true,
        session: validation.session,
        status: validation.status || "pending",
        device: validation.device,
        error: null,
      };
    } catch (error) {
      console.error(`Error getting session status for ${sessionId}:`, error);
      return {
        valid: false,
        status: "error",
        error: error?.message || "Failed to get session status",
        session: null,
        device: null,
      };
    }
  }

  setupWebSocket() {
    try {
      if (this.wss) {
        console.log("[WS] Closing existing WebSocket server");
        this.wss.close();
      }

      this.wss = new WebSocket.Server({ port: config.wsPort });
      console.log(`[WS] WebSocket server started on port ${config.wsPort}`);

      this.wss.on("connection", (ws, req) => {
        const token = new URL(req.url, "http://localhost").searchParams.get(
          "token"
        );
        console.log("[WS] New WebSocket connection attempt", {
          hasToken: !!token,
          url: req.url,
          timestamp: new Date().toISOString(),
        });

        if (token !== config.apiToken) {
          console.log("[WS] Invalid token, closing connection");
          ws.close(1008, "Invalid token");
          return;
        }

        console.log("[WS] Valid token, connection accepted");

        // Keep track of which sessions this client is subscribed to
        const subscribedSessions = new Set();

        ws.on("message", async (message) => {
          try {
            const data = JSON.parse(message.toString());
            console.log("[WS] Message received:", {
              type: data.type,
              sessionId: data.sessionId,
              timestamp: new Date().toISOString(),
            });

            if (data.type === "subscribe" && data.sessionId) {
              console.log(
                `[WS] Client subscribing to session: ${data.sessionId}`
              );

              // Clean up old subscriptions for this session
              const oldWs = this.wsClients.get(data.sessionId);
              if (
                oldWs &&
                oldWs !== ws &&
                oldWs.readyState === WebSocket.OPEN
              ) {
                console.log(
                  `[WS] Closing old WebSocket connection for session: ${data.sessionId}`
                );
                oldWs.close(1000, "New client subscribed");
              }

              // Set up new subscription
              this.wsClients.set(data.sessionId, ws);
              subscribedSessions.add(data.sessionId);

              // Send current session status
              const validation = await this.validateSession(data.sessionId);
              console.log(`[WS] Session validation result:`, {
                sessionId: data.sessionId,
                valid: validation.valid,
                status: validation.status,
                hasDevice: !!validation.device,
                hasSession: !!validation.session,
              });

              if (validation.valid) {
                ws.send(
                  JSON.stringify({
                    type: "connection",
                    sessionId: data.sessionId,
                    status: validation.status || "pending",
                    timestamp: new Date().toISOString(),
                  })
                );
              }

              // If there's a pending QR code, send it immediately
              const qr = this.qrCodeCallbacks.get(data.sessionId);
              if (qr) {
                console.log(
                  `[WS] Sending pending QR code for session: ${data.sessionId}`
                );
                try {
                  ws.send(
                    JSON.stringify({
                      type: "qr",
                      sessionId: data.sessionId,
                      qr,
                      timestamp: new Date().toISOString(),
                    })
                  );
                  console.log(
                    `[WS] Successfully sent pending QR code for session: ${data.sessionId}`
                  );
                } catch (error) {
                  console.error(
                    `[WS] Failed to send pending QR code for session: ${data.sessionId}`,
                    error
                  );
                }
              } else {
                console.log(
                  `[WS] No pending QR code for session: ${data.sessionId}`
                );
              }
            }
          } catch (error) {
            console.error("[WS] Message processing error:", error);
          }
        });

        ws.on("close", () => {
          console.log(
            "[WS] Client disconnected. Cleaning up subscriptions:",
            Array.from(subscribedSessions)
          );
          // Clean up subscriptions for this client
          for (const sessionId of subscribedSessions) {
            if (this.wsClients.get(sessionId) === ws) {
              console.log(`[WS] Removing client from session: ${sessionId}`);
              this.wsClients.delete(sessionId);
            }
          }
          subscribedSessions.clear();
        });

        // Handle errors
        ws.on("error", (error) => {
          console.error("[WS] WebSocket client error:", error);
        });
      });

      // Handle server errors
      this.wss.on("error", (error) => {
        console.error("[WS] WebSocket server error:", error);
      });
    } catch (error) {
      console.error("[WS] Error setting up WebSocket server:", error);
    }
  }

  generateSessionId(userId, alias) {
    return `user_${userId}_device_${alias}`;
  }

  async createSession(userId, alias, phoneNumber = null) {
    try {
      // Check if a device with this userId and alias already exists
      const existingDevice = await Device.findOne({
        where: { userId, alias },
      });

      if (existingDevice) {
        // If device exists, cancel its session first (preserve device record)
        await this.cancelSession(existingDevice.sessionId);
        // Update the existing device instead of creating a new one
        await existingDevice.update({
          phoneNumber,
          status: "pending",
          lastConnection: getJakartaTime(),
        });
        // Use existing sessionId
        const sessionId = existingDevice.sessionId;
        await this.initializeSession(sessionId, existingDevice);
        return {
          sessionId,
          wsEndpoint: `ws://localhost:${config.wsPort}?token=${config.apiToken}`,
        };
      }

      // Create a structured session ID without timestamp
      const sessionId = this.generateSessionId(userId, alias);

      // Create device record
      const device = await Device.create({
        userId,
        sessionId,
        alias,
        phoneNumber,
        status: "pending",
        lastConnection: getJakartaTime(),
      });

      await this.initializeSession(sessionId, device);

      return {
        sessionId,
        wsEndpoint: `ws://localhost:${config.wsPort}?token=${config.apiToken}`,
      };
    } catch (error) {
      console.error("Error creating WhatsApp session:", error);
      throw error;
    }
  }

  async initializeSession(sessionId, device) {
    const { state, saveCreds, removeCreds } = await this.getAuthState(
      sessionId
    );
    const { version, isLatest } = await fetchLatestBaileysVersion();
    console.log(`using WA v${version.join(".")}, isLatest: ${isLatest}`);

    // Create Baileys data store for this session
    const store = this.createDataStore(sessionId);
    console.log(
      `[BAILEYS-STORE] Created store for new session ${sessionId}, binding to socket events`
    );

    const sock = makeWASocket({
      printQRInTerminal: false,
      auth: state,
      defaultQueryTimeoutMs: undefined,
      syncFullHistory: true, // Enable full history sync to get all contacts/chats
    });

    // Bind the store to listen to socket events
    console.log(
      `[BAILEYS-STORE] Binding store to socket events for new session ${sessionId}`
    );
    store.bind(sock.ev);
    console.log(
      `[BAILEYS-STORE] Store successfully bound to socket for new session ${sessionId}`
    );

    // Set up event handlers
    this.setupSessionHandlers(sock, sessionId, saveCreds);

    // Add error handling for the underlying WebSocket to prevent crashes
    if (sock.ws && typeof sock.ws.on === "function") {
      sock.ws.on("error", (error) => {
        console.warn(
          `WebSocket error for session ${sessionId}:`,
          error.message
        );
        // Don't rethrow to prevent process crash
      });
    }

    // Store the session
    this.sessions.set(sessionId, sock);
  }

  async handleIncomingMessage(sessionId, message) {
    try {
      const device = await Device.findOne({ where: { sessionId } });
      if (!device) {
        console.log(`Device ${sessionId} not found`);
        return;
      }

      const sender = message.key.remoteJid;
      const isGroup = sender.includes("@g.us");

      // Skip group messages entirely with our new chat-focused approach
      if (isGroup) {
        console.log(`Skipping group message from ${sender}`);
        return;
      }

      // Only process individual chats (@s.whatsapp.net)
      if (!sender.includes("@s.whatsapp.net")) {
        console.log(`Skipping non-individual chat from ${sender}`);
        return;
      }

      // Skip messages from the bot itself (outgoing messages)
      if (message.key.fromMe === true) {
        console.log(`Skipping own message from ${sender} (fromMe=true)`);
        return;
      }

      const messageContent =
        message.message?.conversation ||
        message.message?.extendedTextMessage?.text ||
        "";

      console.log(
        `Processing individual chat message from ${sender}: ${messageContent}`
      );

      // Get phone number from JID (remove @s.whatsapp.net)
      const phoneNumber = sender.replace("@s.whatsapp.net", "");

      // Import ChatSettings model
      const { ChatSettings } = require("../models");

      // Get or create chat settings record
      let chatSettings = await ChatSettings.findOne({
        where: {
          deviceId: device.id,
          chatId: sender,
        },
      });

      if (!chatSettings) {
        // Create new chat settings for first-time contact
        chatSettings = await ChatSettings.create({
          userId: device.userId,
          sessionId: device.sessionId,
          deviceId: device.id,
          chatId: sender,
          phoneNumber: phoneNumber,
          contactName: message.pushName || "Unknown",
          latestMessage: messageContent,
          latestMessageType: "text",
          latestMessageDirection: "incoming",
          latestMessageTimestamp: new Date(),
          incomingMessageCount: 1,
          outgoingMessageCount: 0,
          // AI auto-reply enabled by default
          aiEnabled: true,
        });
        console.log(`Created new ChatSettings for ${phoneNumber}`);
      } else {
        // Update existing chat settings
        await chatSettings.update({
          contactName: message.pushName || chatSettings.contactName,
          latestMessage: messageContent,
          latestMessageType: "text",
          latestMessageDirection: "incoming",
          latestMessageTimestamp: new Date(),
          incomingMessageCount: chatSettings.incomingMessageCount + 1,
        });
        console.log(`Updated ChatSettings for ${phoneNumber}`);
      }

      // Determine AI settings using 3-tier priority system
      const shouldUseAI = this.shouldUseAI(chatSettings, device);
      const shouldUseAutoReply = this.shouldUseAutoReply(chatSettings, device);

      console.log(`AI Decision for ${phoneNumber}:`, {
        chatAI: chatSettings.aiEnabled,
        deviceAI: device.aiEnabled,
        finalAI: shouldUseAI,
        finalAutoReply: shouldUseAutoReply,
      });

      // Process with AI if enabled
      if (shouldUseAI && messageContent.trim()) {
        // Calculate memory settings with chat-specific overrides
        const config = require("../config/config");
        const memoryHours =
          chatSettings.memoryRetentionHours || config.ai.memoryRetentionHours;
        const maxHistory =
          chatSettings.maxHistoryMessages || config.ai.maxHistoryMessages;

        const aiContext = {
          deviceId: device.id, // Add missing deviceId for AI service
          sessionId: device.sessionId,
          remoteJid: sender,
          aiEnabled: true,
          autoReply: shouldUseAutoReply,
          conversationMemoryEnabled: config.ai.conversationMemoryEnabled, // Use global setting
          maxHistoryLength: maxHistory, // Use chat-specific or default
          expiryMinutes: memoryHours * 60, // Convert hours to minutes
          botName:
            device.aiBotName ||
            device.botName ||
            `Assistant for ${device.alias}`,
          temperature: device.aiTemperature || 0.7,
          maxTokens: device.aiMaxTokens || config.openai.maxTokens,
          // Use device defaults for prompt and triggers
          customPrompt: device.aiPromptTemplate,
          customTriggers: device.aiTriggers,
          // Trigger requirements
          triggerRequired: device.aiTriggerRequired || false,
          // Enhanced context for business use
          productKnowledge: device.productKnowledge,
          salesScripts: device.salesScripts,
          aiLanguage: device.aiLanguage,
          rules: device.aiRules,
        };

        const aiResponse = await this.aiService.processMessage(
          {
            content: messageContent,
            messageType: "text",
            sender: sender,
            isGroup: false,
          },
          aiContext
        );

        if (aiResponse && aiResponse.shouldRespond && aiResponse.content) {
          // Send AI response with natural behavior (read, typing, delay)
          await this.sendNaturalReply(
            device.sessionId,
            sender,
            message.key,
            aiResponse.content
          );

          // Update chat settings with outgoing response
          await chatSettings.update({
            outgoingMessageCount: chatSettings.outgoingMessageCount + 1,
            lastProcessedAt: new Date(),
          });

          console.log(
            `AI response sent to ${phoneNumber}: ${aiResponse.content}`
          );
        }
      }

      // Emit real-time notification (if Socket.IO is available)
      if (this.io) {
        this.io.emit("newMessage", {
          sessionId,
          sender,
          phoneNumber,
          contactName: chatSettings.contactName,
          message: messageContent,
          type: "incoming",
          timestamp: new Date(),
          aiProcessed: shouldUseAI,
          autoReplyUsed: shouldUseAutoReply,
        });
      }
    } catch (error) {
      console.error("Error handling incoming message:", error);
    }
  }

  async updateContact(sessionId, update) {
    try {
      const device = await Device.findOne({ where: { sessionId } });
      if (!device) {
        console.error(`No device found for session ${sessionId}`);
        return;
      }

      const phoneNumber = update.id.split("@")[0];

      await ContactData.upsert({
        userId: device.userId,
        sessionId,
        type: false, // individual contact
        phoneNumber,
        whatsappName: update.notify || update.pushName,
        source: "contact",
        jid: update.id,
        lastSeen: new Date(),
      });
    } catch (error) {
      console.error("Error updating contact:", error);
    }
  }

  async updateChat(sessionId, update) {
    try {
      const device = await Device.findOne({ where: { sessionId } });
      if (!device) {
        console.error(`No device found for session ${sessionId}`);
        return;
      }

      const isGroup = update.id.endsWith("@g.us");

      // Skip status broadcasts and other non-contact updates
      if (
        update.id.includes("status@broadcast") ||
        update.id.includes("@broadcast")
      ) {
        console.log(`Skipping broadcast/status update: ${update.id}`);
        return;
      }

      const phoneNumber = isGroup ? null : update.id.split("@")[0];

      // Validate phone number format for individual chats
      if (!isGroup && phoneNumber) {
        if (!/^\+?[\d\s-]+$/.test(phoneNumber)) {
          console.log(
            `Skipping invalid phone number format: ${phoneNumber} from ID: ${update.id}`
          );
          return;
        }
      }

      await ContactData.upsert({
        userId: device.userId,
        sessionId,
        type: isGroup,
        phoneNumber,
        source: "chat",
        jid: update.id,
        lastSeen: new Date(),
      });
    } catch (error) {
      console.error("Error updating chat:", error);
    }
  }

  async updateGroup(sessionId, update) {
    try {
      const device = await Device.findOne({ where: { sessionId } });
      if (!device) {
        console.error(`No device found for session ${sessionId}`);
        return;
      }

      // Update group info
      await ContactData.upsert({
        userId: device.userId,
        sessionId,
        type: true, // group
        whatsappName: update.subject,
        source: "chat",
        jid: update.id,
        lastSeen: new Date(),
      });

      // Update group members if provided
      if (update.participants) {
        for (const participant of update.participants) {
          const phoneNumber = participant.id.split("@")[0];
          await ContactData.upsert({
            userId: device.userId,
            sessionId,
            type: false, // individual
            phoneNumber,
            source: "groupMember",
            sourceDetail: `Member of ${update.id}|${update.subject}`,
            jid: participant.id,
            lastSeen: new Date(),
          });
        }
      }
    } catch (error) {
      console.error("Error updating group:", error);
    }
  }

  getSession(sessionId) {
    // Only check in-memory sessions
    return this.sessions.get(sessionId);
  }

  async closeSession(sessionId) {
    try {
      // Mark this as an intentional disconnect to prevent auto-reconnection
      this.intentionalDisconnects.set(sessionId, true);

      // Get the session and device
      const { valid, session, device } = await this.validateSession(sessionId);

      if (!valid) {
        throw new Error("Session not found or already closed");
      }

      // Update device status to disconnecting
      if (device) {
        await device.update({
          status: "disconnecting",
          lastConnection: getJakartaTime(),
        });
        this.broadcastSessionUpdate(sessionId, "disconnecting");
      }

      // Close the WhatsApp connection
      if (session) {
        try {
          // Check if WebSocket is still active before logout
          if (session.ws && session.ws.readyState === WebSocket.OPEN) {
            await session.logout();
            console.log(`Session ${sessionId} logged out successfully`);
          } else {
            console.log(
              `Session ${sessionId} WebSocket already closed, skipping logout`
            );
          }
        } catch (error) {
          // Only log as warning if it's not a connection closed error
          if (error.message === "Connection Closed") {
            console.log(
              `Session ${sessionId} already disconnected, logout skipped`
            );
          } else {
            console.warn(
              `Error during session logout for ${sessionId}:`,
              error.message
            );
          }
        }

        try {
          session.end(true);
        } catch (endError) {
          // Suppress WebSocket already closed errors
          if (!endError.message.includes("WebSocket was closed")) {
            console.warn(
              `Error ending session ${sessionId}:`,
              endError.message
            );
          }
        }
      }

      // Clean up all resources
      this.sessions.delete(sessionId);
      this.qrCodeCallbacks.delete(sessionId);
      this.stores.delete(sessionId); // Clean up Baileys store

      // Close and cleanup WebSocket connections
      const ws = this.wsClients.get(sessionId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "connection",
            sessionId,
            status: "deleted",
          })
        );
        ws.close();
      }
      this.wsClients.delete(sessionId);

      // Clean up auth state safely
      try {
        const authState = await this.getAuthState(sessionId);
        if (authState && typeof authState.removeCreds === "function") {
          await authState.removeCreds();
          console.log(`Auth credentials removed for session ${sessionId}`);
        } else {
          console.warn(
            `No removeCreds function available for session ${sessionId}`
          );
        }
      } catch (authError) {
        console.warn(
          `Failed to remove auth credentials for session ${sessionId}:`,
          authError.message
        );
        // Don't throw - continue with cleanup
      }

      // Clean up all database records in transaction
      await sequelize.transaction(async (t) => {
        await Promise.all([
          Message.destroy({ where: { sessionId }, transaction: t }),
          ContactData.destroy({ where: { sessionId }, transaction: t }),
          // If device exists and we're fully deleting, remove the device record
          device?.destroy({ transaction: t }),
        ]);
      });

      return true;
    } catch (error) {
      console.error(`Error closing session ${sessionId}:`, error);
      throw error;
    }
  }

  async cancelSession(sessionId) {
    try {
      // Mark this as an intentional disconnect to prevent auto-reconnection
      this.intentionalDisconnects.set(sessionId, true);

      // Get the session and device
      const { valid, session, device } = await this.validateSession(sessionId);

      if (!valid) {
        throw new Error("Session not found or already closed");
      }

      // Close the WhatsApp connection
      if (session) {
        try {
          // Check if the session has an active connection before attempting logout
          if (session.ws && session.ws.readyState === WebSocket.OPEN) {
            await session.logout();
          } else {
            console.warn(
              `Session ${sessionId} does not have an active WebSocket connection, skipping logout and end`
            );
            // For sessions without active connections, don't try to end either
            // Just skip both logout and end to avoid WebSocket errors
          }
        } catch (error) {
          console.warn(`Error during session logout for ${sessionId}:`, error);
          // Even if logout fails, only try to end the session if WebSocket is active
          try {
            if (
              typeof session.end === "function" &&
              session.ws &&
              session.ws.readyState === WebSocket.OPEN
            ) {
              session.end(true);
            } else {
              console.warn(
                `Skipping session.end() for ${sessionId} due to inactive WebSocket`
              );
            }
          } catch (endError) {
            console.warn(`Error ending session ${sessionId}:`, endError);
          }
        }
      }

      // Clean up memory resources (but keep device record)
      this.sessions.delete(sessionId);
      this.qrCodeCallbacks.delete(sessionId);
      this.stores.delete(sessionId); // Clean up Baileys store

      // Close and cleanup WebSocket connections
      const ws = this.wsClients.get(sessionId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "connection",
            sessionId,
            status: "cancelled",
          })
        );
        ws.close();
      }
      this.wsClients.delete(sessionId);

      // Clean up auth state safely (but keep device record)
      try {
        const authState = await this.getAuthState(sessionId);
        if (authState && typeof authState.removeCreds === "function") {
          await authState.removeCreds();
          console.log(`Auth credentials removed for session ${sessionId}`);
        } else {
          console.warn(
            `No removeCreds function available for session ${sessionId}`
          );
        }
      } catch (authError) {
        console.warn(
          `Failed to remove auth credentials for session ${sessionId}:`,
          authError.message
        );
        // Don't throw - continue with cleanup
      }

      // Clean up only session-related data, but keep device record
      await sequelize.transaction(async (t) => {
        await Promise.all([
          Message.destroy({ where: { sessionId }, transaction: t }),
          ContactData.destroy({ where: { sessionId }, transaction: t }),
          // NOTE: Do NOT destroy device record for cancel operation
        ]);
      });

      return true;
    } catch (error) {
      console.error(`Error cancelling session ${sessionId}:`, error);
      throw error;
    }
  }

  // Send reply with natural human-like behavior
  async sendNaturalReply(sessionId, recipient, messageKey, replyContent) {
    try {
      const session = this.sessions.get(sessionId);
      if (!session) {
        throw new Error(`Session ${sessionId} not found`);
      }

      const config = require("../config/config");
      const naturalSettings = config.ai.naturalReply;

      console.log(`[NATURAL-REPLY] Starting natural reply to ${recipient}`);

      // Skip natural behavior if disabled
      if (!naturalSettings.enabled) {
        console.log(
          `[NATURAL-REPLY] Natural reply disabled, sending direct message`
        );
        await this.sendMessage(sessionId, recipient, replyContent);
        return;
      }

      // Step 1: Mark message as read (if enabled)
      if (naturalSettings.markAsRead) {
        try {
          await session.readMessages([messageKey]);
          console.log(
            `[NATURAL-REPLY] Message marked as read for ${recipient}`
          );
        } catch (readError) {
          console.warn(
            `[NATURAL-REPLY] Could not mark message as read:`,
            readError.message
          );
        }
      }

      // Step 2: Show typing indicator (if enabled)
      if (naturalSettings.showTyping) {
        try {
          await session.sendPresenceUpdate("composing", recipient);
          console.log(`[NATURAL-REPLY] Typing indicator sent to ${recipient}`);
        } catch (typingError) {
          console.warn(
            `[NATURAL-REPLY] Could not send typing indicator:`,
            typingError.message
          );
        }
      }

      // Step 3: Calculate realistic delay based on message length
      const baseDelay = naturalSettings.baseDelay;
      const charDelay = naturalSettings.charDelay;
      const maxDelay = naturalSettings.maxDelay;
      const minDelay = naturalSettings.minDelay;

      const calculatedDelay = Math.max(
        minDelay,
        Math.min(baseDelay + replyContent.length * charDelay, maxDelay)
      );

      console.log(
        `[NATURAL-REPLY] Waiting ${calculatedDelay}ms (typing simulation) for ${recipient}`
      );

      // Wait for the calculated delay
      await new Promise((resolve) => setTimeout(resolve, calculatedDelay));

      // Step 4: Stop typing indicator (if it was enabled)
      if (naturalSettings.showTyping) {
        try {
          await session.sendPresenceUpdate("available", recipient);
          console.log(
            `[NATURAL-REPLY] Stopped typing indicator for ${recipient}`
          );
        } catch (stopTypingError) {
          console.warn(
            `[NATURAL-REPLY] Could not stop typing indicator:`,
            stopTypingError.message
          );
        }
      }

      // Step 5: Send the actual message
      await this.sendMessage(sessionId, recipient, replyContent);
      console.log(`[NATURAL-REPLY] Reply sent naturally to ${recipient}`);
    } catch (error) {
      console.error(
        `[NATURAL-REPLY] Error in natural reply to ${recipient}:`,
        error
      );
      // Fallback to direct message sending
      try {
        await this.sendMessage(sessionId, recipient, replyContent);
        console.log(
          `[NATURAL-REPLY] Fallback direct message sent to ${recipient}`
        );
      } catch (fallbackError) {
        console.error(
          `[NATURAL-REPLY] Fallback also failed for ${recipient}:`,
          fallbackError
        );
        throw fallbackError;
      }
    }
  }

  async sendMessage(sessionId, recipient, message) {
    const validation = await this.validateSession(sessionId);
    if (!validation.valid) {
      throw new Error(validation.error || "Session not found");
    }

    try {
      const device = await Device.findOne({ where: { sessionId } });
      if (!device) {
        throw new Error("Device not found");
      }

      const formattedRecipient = recipient.includes("@s.whatsapp.net")
        ? recipient
        : `${recipient}@s.whatsapp.net`;

      const sent = await validation.session.sendMessage(formattedRecipient, {
        text: message,
      });

      // Update chat settings for outgoing message (only for individual chats)
      if (formattedRecipient.endsWith("@s.whatsapp.net")) {
        try {
          const { ChatSettings } = require("../models");
          const chatId = formattedRecipient;
          const phoneNumber = recipient;

          // Get or create chat settings record
          let chatSettings = await ChatSettings.findOne({
            where: {
              deviceId: device.id,
              chatId: chatId,
            },
          });

          if (!chatSettings) {
            // Create new chat settings for first-time contact
            chatSettings = await ChatSettings.create({
              userId: device.userId,
              sessionId: device.sessionId,
              deviceId: device.id,
              chatId: chatId,
              phoneNumber: phoneNumber,
              contactName: "Unknown",
              latestMessage: message,
              latestMessageType: "text",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              incomingMessageCount: 0,
              outgoingMessageCount: 1,
              // AI auto-reply enabled by default
              aiEnabled: true,
            });
          } else {
            // Update existing chat settings
            await chatSettings.update({
              latestMessage: message,
              latestMessageType: "text",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              outgoingMessageCount: chatSettings.outgoingMessageCount + 1,
            });
          }

          console.log(
            `Updated chat settings for outgoing message to ${phoneNumber}`
          );
        } catch (error) {
          console.error(
            "Error updating chat settings for outgoing message:",
            error
          );
        }
      }

      return {
        success: true,
        messageId: sent?.key?.id || null,
      };
    } catch (error) {
      console.error("Error sending message:", error);
      throw error;
    }
  }

  async sendImage(sessionId, recipient, imageBuffer, caption = "") {
    const validation = await this.validateSession(sessionId);
    if (!validation.valid) {
      throw new Error(validation.error || "Session not found");
    }

    try {
      const device = await Device.findOne({ where: { sessionId } });
      if (!device) {
        throw new Error("Device not found");
      }

      const formattedRecipient = recipient.includes("@s.whatsapp.net")
        ? recipient
        : `${recipient}@s.whatsapp.net`;

      const sent = await validation.session.sendMessage(formattedRecipient, {
        image: imageBuffer,
        caption: caption,
      });

      // Update chat settings for outgoing image (only for individual chats)
      if (formattedRecipient.endsWith("@s.whatsapp.net")) {
        try {
          const { ChatSettings } = require("../models");
          const chatId = formattedRecipient;
          const phoneNumber = recipient;

          // Get or create chat settings record
          let chatSettings = await ChatSettings.findOne({
            where: {
              deviceId: device.id,
              chatId: chatId,
            },
          });

          if (!chatSettings) {
            // Create new chat settings for first-time contact
            chatSettings = await ChatSettings.create({
              userId: device.userId,
              sessionId: device.sessionId,
              deviceId: device.id,
              chatId: chatId,
              phoneNumber: phoneNumber,
              contactName: "Unknown",
              latestMessage: caption || "[Image]",
              latestMessageType: "image",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              incomingMessageCount: 0,
              outgoingMessageCount: 1,
              // AI auto-reply enabled by default
              aiEnabled: true,
            });
          } else {
            // Update existing chat settings
            await chatSettings.update({
              latestMessage: caption || "[Image]",
              latestMessageType: "image",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              outgoingMessageCount: chatSettings.outgoingMessageCount + 1,
            });
          }

          console.log(
            `Updated chat settings for outgoing image to ${phoneNumber}`
          );
        } catch (error) {
          console.error(
            "Error updating chat settings for outgoing image:",
            error
          );
        }
      }

      return {
        success: true,
        messageId: sent?.key?.id || null,
      };
    } catch (error) {
      console.error("Error sending image:", error);
      throw error;
    }
  }

  async sendVideo(sessionId, recipient, buffer, caption = "") {
    try {
      const { valid, session, device } = await this.validateSession(sessionId);
      if (!valid || !session) {
        throw new Error("Invalid or inactive session");
      }

      // Send the video
      const sent = await session.sendMessage(recipient, {
        video: buffer,
        caption: caption,
        mimetype: "video/mp4",
      });

      // Update chat settings for outgoing video (only for individual chats)
      const formattedRecipient = recipient.includes("@s.whatsapp.net")
        ? recipient
        : `${recipient}@s.whatsapp.net`;

      if (formattedRecipient.endsWith("@s.whatsapp.net")) {
        try {
          const { ChatSettings } = require("../models");
          const chatId = formattedRecipient;
          const phoneNumber = recipient.replace("@s.whatsapp.net", "");

          // Get or create chat settings record
          let chatSettings = await ChatSettings.findOne({
            where: {
              deviceId: device.id,
              chatId: chatId,
            },
          });

          if (!chatSettings) {
            // Create new chat settings for first-time contact
            chatSettings = await ChatSettings.create({
              userId: device.userId,
              sessionId: device.sessionId,
              deviceId: device.id,
              chatId: chatId,
              phoneNumber: phoneNumber,
              contactName: "Unknown",
              latestMessage: caption || "[Video]",
              latestMessageType: "video",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              incomingMessageCount: 0,
              outgoingMessageCount: 1,
              // AI auto-reply enabled by default
              aiEnabled: true,
            });
          } else {
            // Update existing chat settings
            await chatSettings.update({
              latestMessage: caption || "[Video]",
              latestMessageType: "video",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              outgoingMessageCount: chatSettings.outgoingMessageCount + 1,
            });
          }

          console.log(
            `Updated chat settings for outgoing video to ${phoneNumber}`
          );
        } catch (error) {
          console.error(
            "Error updating chat settings for outgoing video:",
            error
          );
        }
      }

      return {
        success: true,
        messageId: sent?.key?.id || null,
      };
    } catch (error) {
      console.error("Error sending video:", error);
      throw error;
    }
  }

  async sendDocument(sessionId, recipient, buffer, fileName) {
    try {
      const { valid, session, device } = await this.validateSession(sessionId);
      if (!valid || !session) {
        throw new Error("Invalid or inactive session");
      }

      // Send the document
      const sent = await session.sendMessage(recipient, {
        document: buffer,
        fileName: fileName,
        mimetype: getMimeType(fileName),
      });

      // Update chat settings for outgoing document (only for individual chats)
      const formattedRecipient = recipient.includes("@s.whatsapp.net")
        ? recipient
        : `${recipient}@s.whatsapp.net`;

      if (formattedRecipient.endsWith("@s.whatsapp.net")) {
        try {
          const { ChatSettings } = require("../models");
          const chatId = formattedRecipient;
          const phoneNumber = recipient.replace("@s.whatsapp.net", "");

          // Get or create chat settings record
          let chatSettings = await ChatSettings.findOne({
            where: {
              deviceId: device.id,
              chatId: chatId,
            },
          });

          if (!chatSettings) {
            // Create new chat settings for first-time contact
            chatSettings = await ChatSettings.create({
              userId: device.userId,
              sessionId: device.sessionId,
              deviceId: device.id,
              chatId: chatId,
              phoneNumber: phoneNumber,
              contactName: "Unknown",
              latestMessage: `[Document: ${fileName}]`,
              latestMessageType: "document",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              incomingMessageCount: 0,
              outgoingMessageCount: 1,
              // AI auto-reply enabled by default
              aiEnabled: true,
            });
          } else {
            // Update existing chat settings
            await chatSettings.update({
              latestMessage: `[Document: ${fileName}]`,
              latestMessageType: "document",
              latestMessageDirection: "outgoing",
              latestMessageTimestamp: new Date(),
              outgoingMessageCount: chatSettings.outgoingMessageCount + 1,
            });
          }

          console.log(
            `Updated chat settings for outgoing document to ${phoneNumber}`
          );
        } catch (error) {
          console.error(
            "Error updating chat settings for outgoing document:",
            error
          );
        }
      }

      return {
        success: true,
        messageId: sent?.key?.id || null,
      };
    } catch (error) {
      console.error("Error sending document:", error);
      throw error;
    }
  }

  async getAllSessions() {
    try {
      // Get sessions from database only
      const devices = await Device.findAll({
        attributes: [
          "sessionId",
          "userId",
          "alias",
          "status",
          "lastConnection",
        ],
        where: {
          status: {
            [Op.ne]: "deleted",
          },
        },
      });

      return devices.map((d) => d.sessionId);
    } catch (error) {
      console.error("Error getting all sessions:", error);
      throw error;
    }
  }

  // Add methods to fetch data from database
  async getMessages(sessionId, remoteJid, limit = 50, before = null) {
    const query = { sessionId, remoteJid };
    if (before) {
      query.timestamp = { $lt: before };
    }
    return Message.find(query).sort({ timestamp: -1 }).limit(limit);
  }

  async getChats(sessionId) {
    return ContactData.findAll({
      where: {
        sessionId,
        source: "chat",
      },
    });
  }

  async getContacts(sessionId) {
    return ContactData.findAll({
      where: {
        sessionId,
        source: "contact",
      },
    });
  }

  async getGroups(sessionId) {
    const groups = await ContactData.findAll({
      where: {
        sessionId,
        type: true,
        source: "chat",
      },
    });

    // For each group, get its members
    for (const group of groups) {
      group.members = await ContactData.findAll({
        where: {
          sessionId,
          source: "groupMember",
          sourceDetail: { [Op.like]: `Member of ${group.jid}|%` },
        },
      });
    }

    return groups;
  }

  async getUserDevices(userId) {
    return Device.findAll({
      where: { userId },
      order: [["lastConnection", "DESC"]],
    });
  }

  async logoutSession(sessionId) {
    const validation = await this.validateSession(sessionId);
    if (!validation.valid) {
      return false;
    }

    try {
      // Logout from WhatsApp
      await validation.session.logout();

      // Don't end the session, just logout
      this.sessions.delete(sessionId);

      // Update device status
      if (validation.device) {
        await validation.device.update({
          status: "logged_out",
          lastConnection: getJakartaTime(),
          lastError: null,
        });
      }

      // Notify WebSocket clients
      const ws = this.wsClients.get(sessionId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "connection",
            sessionId,
            status: "logged_out",
          })
        );
      }

      return true;
    } catch (error) {
      console.error("Error logging out session:", error);
      if (validation.device) {
        await validation.device.update({
          status: "error",
          lastError: error.message,
          lastConnection: getJakartaTime(),
        });
      }
      throw error;
    }
  }

  async logoutSessionWithAuthClear(sessionId) {
    const validation = await this.validateSession(sessionId);
    if (!validation.valid) {
      return false;
    }

    try {
      // Logout from WhatsApp
      if (validation.session) {
        try {
          await validation.session.logout();
        } catch (logoutError) {
          console.warn(
            `Error during logout for ${sessionId}:`,
            logoutError.message
          );
          // Continue with cleanup even if logout fails
        }
      }

      // Remove session from memory
      this.sessions.delete(sessionId);

      // Clear auth credentials from database
      try {
        const { removeCreds } = await this.getAuthState(sessionId);
        if (typeof removeCreds === "function") {
          await removeCreds();
          console.log(`Auth credentials cleared for session ${sessionId}`);
        } else {
          console.warn(
            `No removeCreds function available for session ${sessionId}`
          );
        }
      } catch (authError) {
        console.warn(
          `Failed to clear auth credentials for ${sessionId}:`,
          authError.message
        );
        // Don't throw - continue with device status update
      }

      // Update device status
      if (validation.device) {
        await validation.device.update({
          status: "logged_out",
          lastConnection: getJakartaTime(),
          lastError: null,
        });
      }

      // Notify WebSocket clients
      const ws = this.wsClients.get(sessionId);
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: "connection",
            sessionId,
            status: "logged_out",
          })
        );
      }

      return true;
    } catch (error) {
      console.error("Error logging out session with auth clear:", error);
      if (validation.device) {
        await validation.device.update({
          status: "error",
          lastError: error.message,
          lastConnection: getJakartaTime(),
        });
      }
      throw error;
    }
  }

  async reloadSession(sessionId) {
    const validation = await this.validateSession(sessionId);
    if (!validation.valid) {
      return false;
    }

    // Check if session is in QR timeout state - don't reload if it is
    const qrAttempts = this.qrAttempts.get(sessionId) || 0;

    if (qrAttempts >= this.maxQRAttempts) {
      console.log(
        `[RELOAD] Refusing to reload session ${sessionId} - already at max QR attempts (${qrAttempts}/${this.maxQRAttempts})`
      );

      // Mark as intentionally disconnected to prevent further attempts
      this.intentionalDisconnects.set(sessionId, true);

      // Update device status to error
      if (validation.device) {
        await validation.device.update({
          status: "error",
          lastError: "QR code scan timeout - maximum attempts exceeded",
          lastConnection: getJakartaTime(),
        });
      }

      return false;
    }

    try {
      // End current session safely
      if (validation.session) {
        try {
          // Check if session has an active WebSocket before ending
          if (
            validation.session.ws &&
            validation.session.ws.readyState === WebSocket.OPEN
          ) {
            await validation.session.end();
          } else {
            console.warn(
              `Session ${sessionId} WebSocket not active, forcing cleanup`
            );
            // Just clean up without waiting for end()
          }
        } catch (endError) {
          console.warn(
            `Error ending session ${sessionId} during reload:`,
            endError
          );
        }
        this.sessions.delete(sessionId);
      }

      // Update device status to connecting
      if (validation.device) {
        await validation.device.update({
          status: "connecting",
          lastError: null,
          lastConnection: getJakartaTime(),
        });
      }

      // Get auth state
      const { state, saveCreds, removeCreds } = await this.getAuthState(
        sessionId
      );

      const { version, isLatest } = await fetchLatestBaileysVersion();
      console.log(`using WA v${version.join(".")}, isLatest: ${isLatest}`);

      // Create new session with stored auth
      const sock = makeWASocket({
        printQRInTerminal: false,
        auth: state,
        defaultQueryTimeoutMs: undefined,
        version,
      });

      // Set up event handlers
      this.setupSessionHandlers(sock, sessionId, saveCreds);

      // Store new session
      this.sessions.set(sessionId, sock);

      return true;
    } catch (error) {
      console.error("Error reloading session:", error);
      if (validation.device) {
        await validation.device.update({
          status: "error",
          lastError: error.message,
          lastConnection: getJakartaTime(),
        });
      }
      throw error;
    }
  }

  async reloginSession(sessionId) {
    try {
      console.log(
        `[RELOGIN] Starting relogin process for session ${sessionId}`
      );

      // Reset QR attempts for fresh start
      this.resetQRAttempts(sessionId);

      // Close existing session if any
      const session = this.sessions.get(sessionId);
      if (session) {
        console.log(`[RELOGIN] Closing existing session for ${sessionId}`);
        try {
          // Check if session has an active WebSocket before attempting logout
          if (session.ws && session.ws.readyState === WebSocket.OPEN) {
            await session.logout();
            await session.end();
          } else {
            console.warn(
              `[RELOGIN] Session ${sessionId} WebSocket not active, skipping logout/end`
            );
          }
        } catch (error) {
          console.warn(
            `[RELOGIN] Error during session cleanup: ${error.message}`
          );
        }
        this.sessions.delete(sessionId);
      }

      // Update device status to connecting
      const device = await Device.findOne({ where: { sessionId } });
      if (device) {
        console.log(`[RELOGIN] Updating device status for ${sessionId}`);
        await device.update({
          status: "connecting",
          lastError: null,
          lastConnection: getJakartaTime(),
        });
      }

      // Clear auth data
      console.log(`[RELOGIN] Setting up auth state for ${sessionId}`);
      const { state, saveCreds, removeCreds } = await this.getAuthState(
        sessionId
      );

      // Remove existing credentials
      console.log(`[RELOGIN] Removing existing credentials for ${sessionId}`);
      if (typeof removeCreds === "function") {
        await removeCreds();
        console.log(
          `[RELOGIN] Credentials removed successfully for ${sessionId}`
        );
      } else {
        console.warn(
          `[RELOGIN] No removeCreds function available for ${sessionId}`
        );
      }

      const { version, isLatest } = await fetchLatestBaileysVersion();
      console.log(
        `[RELOGIN] Using WA v${version.join(".")}, isLatest: ${isLatest}`
      );

      // Create new session (this will generate new QR)
      console.log(`[RELOGIN] Creating new WhatsApp session for ${sessionId}`);
      const sock = makeWASocket({
        printQRInTerminal: true, // Enable this temporarily for debugging
        auth: state,
        defaultQueryTimeoutMs: undefined,
        version,
        browser: ["Chrome (Linux)", "", ""],
        logger: P({ level: "silent" }),
      });

      // Set up event handlers
      console.log(`[RELOGIN] Setting up event handlers for ${sessionId}`);
      this.setupSessionHandlers(sock, sessionId, saveCreds);

      // Store new session
      this.sessions.set(sessionId, sock);

      console.log(`[RELOGIN] Relogin process completed for ${sessionId}`);
      return {
        sessionId,
        wsEndpoint: `ws://localhost:${config.wsPort}?token=${config.apiToken}`,
      };
    } catch (error) {
      console.error(`[RELOGIN] Error during relogin for ${sessionId}:`, error);
      const device = await Device.findOne({ where: { sessionId } });
      if (device) {
        await device.update({
          status: "error",
          lastError: error.message,
          lastConnection: getJakartaTime(),
        });
      }
      throw error;
    }
  }

  // Helper method to setup session event handlers
  setupSessionHandlers(sock, sessionId, saveCreds) {
    // Handle connection updates
    sock.ev.on("connection.update", async (update) => {
      try {
        const { connection, lastDisconnect, qr } = update;
        console.log("Connection update:", {
          sessionId,
          connection,
          hasQR: !!qr,
          disconnectReason: lastDisconnect?.error?.message,
          statusCode: lastDisconnect?.error?.output?.statusCode,
          timestamp: new Date().toISOString(),
        });

        const device = await Device.findOne({ where: { sessionId } });

        if (!device) {
          console.error(`No device found for session ${sessionId}`);
          return;
        }

        if (qr) {
          console.log(`[QR] Received new QR code for session ${sessionId}`);

          // Check QR attempt limits before proceeding
          const qrAttempts = this.qrAttempts.get(sessionId) || 0;

          if (qrAttempts >= this.maxQRAttempts) {
            console.log(
              `[QR] Session ${sessionId} has exceeded ${this.maxQRAttempts} QR attempts, stopping`
            );

            // Update device status to error (QR timeout)
            await device.update({
              status: "error",
              lastError: "QR code scan timeout - please try again later",
              lastConnection: getJakartaTime(),
            });

            // Broadcast timeout status
            this.broadcastSessionUpdate(sessionId, "qr_timeout", {
              error: "QR code scan timeout - please try again later",
              message: "Maximum QR attempts reached",
            });

            // Clean up and close session
            await this.cleanupFailedSession(sessionId);
            return;
          }

          // Increment QR attempts
          this.qrAttempts.set(sessionId, qrAttempts + 1);
          console.log(
            `[QR] QR attempt ${qrAttempts + 1}/${
              this.maxQRAttempts
            } for session ${sessionId}`
          );

          // Store QR code
          this.qrCodeCallbacks.set(sessionId, qr);

          // Update device status to pending (waiting for QR scan)
          await device.update({
            status: "pending",
            lastError: null,
            lastConnection: getJakartaTime(),
          });

          // Broadcast QR code to all connected WebSocket clients
          const ws = this.wsClients.get(sessionId);
          if (ws && ws.readyState === WebSocket.OPEN) {
            console.log(
              `[QR] Broadcasting QR code to WebSocket client for session ${sessionId}`
            );
            try {
              ws.send(
                JSON.stringify({
                  type: "qr",
                  sessionId,
                  qr,
                  attempt: qrAttempts + 1,
                  maxAttempts: this.maxQRAttempts,
                  timestamp: new Date().toISOString(),
                })
              );
              console.log(
                `[QR] Successfully sent QR code for session ${sessionId}`
              );
            } catch (wsError) {
              console.error(
                `[QR] Failed to send QR code via WebSocket for session ${sessionId}:`,
                wsError
              );
            }
          } else {
            console.log(
              `[QR] No active WebSocket connection for session ${sessionId}. Client status:`,
              {
                exists: !!ws,
                readyState: ws ? ws.readyState : "no client",
                clientsCount: this.wsClients.size,
              }
            );
          }

          // Also broadcast a session update with attempt info
          this.broadcastSessionUpdate(sessionId, "pending", {
            hasQR: true,
            message: `Waiting for QR code scan (attempt ${qrAttempts + 1}/${
              this.maxQRAttempts
            })`,
            attempt: qrAttempts + 1,
            maxAttempts: this.maxQRAttempts,
          });
        }

        if (connection === "close") {
          const statusCode = lastDisconnect?.error?.output?.statusCode;
          const errorMessage = lastDisconnect?.error?.message;

          // Handle different disconnect scenarios
          let shouldReconnect = true;
          let reconnectDelay = 0;
          let status = "disconnected";

          // Check if this was an intentional disconnect first
          if (this.intentionalDisconnects.has(sessionId)) {
            shouldReconnect = false;
            status = "disconnected";
            console.log(
              `Session ${sessionId} was intentionally disconnected, preventing reconnection`
            );
            // Remove the flag after handling
            this.intentionalDisconnects.delete(sessionId);
          }
          // Handle specific error cases
          else if (statusCode === DisconnectReason.loggedOut) {
            shouldReconnect = false;
            status = "logged_out";
          } else if (errorMessage?.includes("Intentional Logout")) {
            // Handle Baileys intentional logout
            shouldReconnect = false;
            status = "disconnected";
            console.log(
              `Session ${sessionId} logged out intentionally, preventing reconnection`
            );
          } else if (statusCode === 401 && errorMessage?.includes("conflict")) {
            // Session conflict detected
            shouldReconnect = false;
            status = "conflict";
            errorMessage = "WhatsApp session was opened elsewhere";

            // Clean up the conflicted session
            await this.cleanupFailedSession(sessionId);
          } else if (errorMessage?.includes("Stream Errored")) {
            if (errorMessage.includes("conflict")) {
              // Another type of conflict
              shouldReconnect = false;
              status = "conflict";
              errorMessage = "WhatsApp connection conflict detected";
            } else {
              // Other stream errors - attempt reconnection
              status = "reconnecting";
              reconnectDelay = this.getReconnectDelay(sessionId);
              console.log(
                `Stream error for ${sessionId}, reconnecting in ${reconnectDelay}ms`
              );
            }
          } else if (errorMessage?.includes("Connection Closed")) {
            status = "reconnecting";
            reconnectDelay = 1000; // Quick reconnect for simple connection drops
          } else if (errorMessage?.includes("QR refs attempts ended")) {
            // Handle QR timeout - check if we should give up
            const qrAttempts = this.qrAttempts.get(sessionId) || 0;

            if (qrAttempts >= this.maxQRAttempts) {
              // Give up after max attempts
              shouldReconnect = false;
              status = "error"; // Use valid enum status
              errorMessage = "QR code scan timeout - please try again later";
              console.log(
                `Session ${sessionId} QR timeout after ${qrAttempts} attempts - FINAL STOP`
              );

              // Mark as intentionally disconnected to prevent further reconnections
              this.intentionalDisconnects.set(sessionId, true);

              // Clean up QR tracking
              this.qrAttempts.delete(sessionId);
              this.clearQRTimeout(sessionId);
            } else {
              // Increment attempts and try once more
              this.qrAttempts.set(sessionId, qrAttempts + 1);
              status = "reconnecting";
              reconnectDelay = 2000; // Wait 2 seconds before retry
              console.log(
                `Session ${sessionId} QR timeout, attempt ${qrAttempts + 1}/${
                  this.maxQRAttempts
                }`
              );
            }
          }

          // Update device status
          await device.update({
            status,
            lastConnection: getJakartaTime(),
            lastError: errorMessage || null,
          });

          // Notify WebSocket clients
          const broadcastStatus =
            status === "error" && errorMessage?.includes("QR code scan timeout")
              ? "qr_timeout"
              : status;
          this.broadcastSessionUpdate(sessionId, broadcastStatus, {
            error: errorMessage,
            reconnectDelay,
            statusCode,
          });

          if (shouldReconnect) {
            // Check if session is already in QR timeout state
            const currentQRAttempts = this.qrAttempts.get(sessionId) || 0;

            if (currentQRAttempts >= this.maxQRAttempts) {
              console.log(
                `[RECONNECT] Skipping reconnection for ${sessionId} - already at max QR attempts (${currentQRAttempts}/${this.maxQRAttempts})`
              );
              shouldReconnect = false;
              // Mark as intentionally disconnected to prevent further attempts
              this.intentionalDisconnects.set(sessionId, true);
            } else {
              // Schedule reconnection attempt
              setTimeout(async () => {
                try {
                  console.log(`Attempting to reconnect session ${sessionId}`);
                  await this.reloadSession(sessionId);
                } catch (reconnectError) {
                  console.error(
                    `Failed to reconnect session ${sessionId}:`,
                    reconnectError
                  );
                  // If reconnection fails, try again with increased delay
                  const nextDelay = this.getReconnectDelay(sessionId, true);
                  this.broadcastSessionUpdate(sessionId, "reconnect_failed", {
                    error: reconnectError.message,
                    nextAttempt: nextDelay,
                  });
                }
              }, reconnectDelay);
            }
          } else if (status === "conflict") {
            // For conflicts, we should clean up and require manual relogin
            console.log(
              `Session ${sessionId} requires relogin due to conflict`
            );
            this.broadcastSessionUpdate(sessionId, "requires_relogin", {
              error: errorMessage,
              message: "Please relogin to WhatsApp Web",
            });
          }
        } else if (connection === "open") {
          // Reset reconnection attempts on successful connection
          this.resetReconnectAttempts(sessionId);

          // Reset QR attempts on successful connection
          this.qrAttempts.delete(sessionId);
          this.clearQRTimeout(sessionId);

          // Update device status
          await device.update({
            status: "connected",
            lastConnection: getJakartaTime(),
            lastError: null,
          });

          // Notify WebSocket clients
          this.broadcastSessionUpdate(sessionId, "connected");

          // Clear any pending QR codes since we're now connected
          this.qrCodeCallbacks.delete(sessionId);

          console.log(
            `[CONNECTION] Session ${sessionId} successfully connected to WhatsApp`
          );
        }
      } catch (error) {
        console.error(
          `Error handling connection update for session ${sessionId}:`,
          error
        );
      }
    });

    // Handle messages
    sock.ev.on("messages.upsert", async (m) => {
      if (m.type === "notify") {
        for (const msg of m.messages) {
          await this.handleIncomingMessage(sessionId, msg);
        }
      }
    });

    // Handle messaging history sync - this is where we get real contacts!
    sock.ev.on(
      "messaging-history.set",
      async ({
        chats: newChats,
        contacts: newContacts,
        messages: newMessages,
        syncType,
      }) => {
        try {
          console.log(
            `[HISTORY-SYNC] Received messaging history for session ${sessionId}`
          );
          console.log(
            `[HISTORY-SYNC] syncType: ${syncType}, chats: ${
              newChats?.length || 0
            }, contacts: ${newContacts?.length || 0}, messages: ${
              newMessages?.length || 0
            }`
          );

          // Process and save real contacts from messaging history
          if (newContacts && newContacts.length > 0) {
            console.log(
              `[HISTORY-SYNC] Processing ${newContacts.length} contacts from messaging history`
            );

            // Filter for individual contacts (not groups)
            const individualContacts = newContacts.filter(
              (contact) => contact.id && contact.id.endsWith("@s.whatsapp.net")
            );

            console.log(
              `[HISTORY-SYNC] Found ${individualContacts.length} individual contacts`
            );

            if (individualContacts.length > 0) {
              // Get device info
              const device = await Device.findOne({ where: { sessionId } });
              if (device) {
                // Save contacts to database with source = 'messaging_history'
                const savedContacts = await this.saveHistoryContactsToDatabase(
                  device.id,
                  individualContacts
                );
                console.log(
                  `[HISTORY-SYNC] Saved ${savedContacts.length} contacts from messaging history to database`
                );
              }
            }
          }

          // Also process chats for contact information
          if (newChats && newChats.length > 0) {
            console.log(
              `[HISTORY-SYNC] Processing ${newChats.length} chats from messaging history`
            );

            // Filter for individual chats
            const individualChats = newChats.filter(
              (chat) =>
                chat.id &&
                chat.id.endsWith("@s.whatsapp.net") &&
                !chat.id.includes("@g.us")
            );

            console.log(
              `[HISTORY-SYNC] Found ${individualChats.length} individual chats`
            );

            if (individualChats.length > 0) {
              // Get device info
              const device = await Device.findOne({ where: { sessionId } });
              if (device) {
                // Convert chats to contact format and save
                const chatContacts = individualChats.map((chat) => {
                  console.log(`[CHAT-CONTACT] Processing chat ${chat.id}:`);
                  console.log(
                    `[CHAT-CONTACT] Full chat data:`,
                    JSON.stringify(chat, null, 2)
                  );

                  const extractedName =
                    chat.name ||
                    chat.notify ||
                    chat.pushName ||
                    chat.displayName ||
                    (chat.contact && chat.contact.displayName) ||
                    (chat.contact && chat.contact.name) ||
                    "Unknown";

                  console.log(
                    `[CHAT-CONTACT] Extracted name: "${extractedName}"`
                  );

                  return {
                    id: chat.id,
                    name: extractedName,
                    notify: chat.notify,
                    conversationTimestamp: chat.conversationTimestamp,
                    unreadCount: chat.unreadCount,
                  };
                });

                const savedChatContacts =
                  await this.saveHistoryContactsToDatabase(
                    device.id,
                    chatContacts,
                    "messaging_history_chats"
                  );
                console.log(
                  `[HISTORY-SYNC] Saved ${savedChatContacts.length} chat contacts from messaging history to database`
                );
              }
            }
          }
        } catch (error) {
          console.error(
            `[HISTORY-SYNC] Error processing messaging history for session ${sessionId}:`,
            error
          );
        }
      }
    );

    // Only set up contact/chat/group handlers if contact saving is enabled
    if (config.database.saveContacts) {
      // Handle contacts
      sock.ev.on("contacts.update", async (updates) => {
        for (const update of updates) {
          await this.updateContact(sessionId, update);
        }
      });

      // Handle chats
      sock.ev.on("chats.update", async (updates) => {
        for (const update of updates) {
          await this.updateChat(sessionId, update);
        }
      });

      // Handle groups
      sock.ev.on("groups.update", async (updates) => {
        for (const update of updates) {
          await this.updateGroup(sessionId, update);
        }
      });
    } else {
      console.log(
        "Contact saving is disabled, skipping contact/chat/group handlers"
      );
    }

    // Save credentials whenever they are updated
    sock.ev.on("creds.update", saveCreds);

    // Handle general socket errors to prevent uncaught exceptions
    sock.ev.on("error", (error) => {
      console.error(`Socket error for session ${sessionId}:`, error);
      // Don't rethrow the error to prevent process crash
    });
  }

  // Helper method to manage reconnection delays with exponential backoff
  getReconnectDelay(sessionId, increment = false) {
    if (!this.reconnectAttempts) {
      this.reconnectAttempts = new Map();
    }

    let attempts = this.reconnectAttempts.get(sessionId) || 0;
    if (increment) {
      attempts++;
      this.reconnectAttempts.set(sessionId, attempts);
    }

    // Exponential backoff: 2^n * 1000ms, max 5 minutes
    const delay = Math.min(Math.pow(2, attempts) * 1000, 300000);
    return delay;
  }

  // Reset reconnection attempts counter
  resetReconnectAttempts(sessionId) {
    if (this.reconnectAttempts) {
      this.reconnectAttempts.delete(sessionId);
    }
  }

  // Clear QR timeout timer
  clearQRTimeout(sessionId) {
    const timer = this.qrTimeouts.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      this.qrTimeouts.delete(sessionId);
    }
  }

  // Get current QR code for a session
  async getCurrentQR(sessionId) {
    return this.qrCodeCallbacks.get(sessionId);
  }

  // Reset QR attempts for a session (for manual retry)
  resetQRAttempts(sessionId) {
    this.qrAttempts.delete(sessionId);
    this.clearQRTimeout(sessionId);
    console.log(`QR attempts reset for session ${sessionId}`);
  }

  // Check if a session is active and connected
  isSessionActive(sessionId) {
    const session = this.sessions.get(sessionId);
    return session && session.user && session.user.id;
  }

  async validateConnection(deviceId) {
    const device = await Device.findByPk(deviceId);
    if (!device) {
      throw new Error("Device not found");
    }

    const session = this.sessions.get(device.sessionId);
    if (!session) {
      throw new Error("Device is not connected to WhatsApp");
    }

    return { device, socket: session };
  }

  async getContacts(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      // Check if store exists and has contacts
      if (!socket.store || !socket.store.contacts) {
        console.warn(`No contacts store available for device ${deviceId}`);
        return [];
      }

      const contacts = socket.store.contacts;

      // Handle both object and Map types
      const contactEntries =
        contacts instanceof Map
          ? Array.from(contacts.entries())
          : Object.entries(contacts);

      return contactEntries.map(([id, contact]) => ({
        jid: id,
        whatsappName:
          contact.notify || contact.verifiedName || contact.name || "",
        phoneNumber: id.split("@")[0],
        type: id.includes("@g.us"),
        status: contact.status || "",
        pictureUrl: contact.imgUrl || null,
      }));
    } catch (error) {
      console.error(`Error fetching contacts for device ${deviceId}:`, error);
      throw new Error(`Failed to fetch contacts: ${error.message}`);
    }
  }

  async getChats(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      // Check if store exists and has chats
      if (!socket.store || !socket.store.chats) {
        console.warn(`No chats store available for device ${deviceId}`);
        return [];
      }

      // Handle both Map and object types with array() method
      let chats;
      if (
        socket.store.chats.array &&
        typeof socket.store.chats.array === "function"
      ) {
        chats = socket.store.chats.array();
      } else if (socket.store.chats instanceof Map) {
        chats = Array.from(socket.store.chats.values());
      } else {
        chats = Object.values(socket.store.chats);
      }

      return chats.map((chat) => ({
        jid: chat.id,
        whatsappName: chat.name || "",
        phoneNumber: chat.id.split("@")[0],
        type: chat.id.includes("@g.us"),
        unreadCount: chat.unreadCount || 0,
        timestamp: chat.conversationTimestamp
          ? new Date(chat.conversationTimestamp)
          : null,
        isReadOnly: chat.readOnly || false,
        isMuted: chat.mute > 0,
        lastMessageTimestamp: chat.lastMessageRecvTimestamp
          ? new Date(chat.lastMessageRecvTimestamp)
          : null,
      }));
    } catch (error) {
      console.error(`Error fetching chats for device ${deviceId}:`, error);
      throw new Error(`Failed to fetch chats: ${error.message}`);
    }
  }

  async getGroupMembers(deviceId, groupId) {
    if (!groupId.endsWith("@g.us")) {
      throw new Error("Invalid group ID format");
    }

    const { device, socket } = await this.validateConnection(deviceId);

    try {
      const groupMetadata = await socket.groupMetadata(groupId);

      const members = groupMetadata.participants.map((participant) => ({
        jid: participant.id,
        phoneNumber: participant.id.split("@")[0],
        isAdmin:
          participant.admin === "admin" || participant.admin === "superadmin",
        isSuperAdmin: participant.admin === "superadmin",
        joinedTimestamp: new Date(participant.addedTimestamp * 1000),
      }));

      return {
        groupId: groupId,
        groupName: groupMetadata.subject,
        groupCreator: groupMetadata.owner || null,
        creationTimestamp: new Date(groupMetadata.creation * 1000),
        memberCount: groupMetadata.size,
        members,
      };
    } catch (error) {
      throw new Error("Group not found or access denied");
    }
  }

  async getProfilePicture(deviceId, jid) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      const ppUrl = await socket.profilePictureUrl(jid, "image");
      return { url: ppUrl };
    } catch (error) {
      return { url: null };
    }
  }

  async getPresenceStatus(deviceId, jid) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      const presence = await socket.presenceSubscribe(jid);
      return {
        jid,
        status: presence.status || "unavailable",
        lastSeen: presence.lastSeen || null,
      };
    } catch (error) {
      throw new Error("Could not fetch presence status");
    }
  }

  async getBusinessProfile(deviceId, jid) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      const business = await socket.getBusinessProfile(jid);
      return business || null;
    } catch (error) {
      return null;
    }
  }

  // Live WhatsApp data fetching methods (directly from WhatsApp servers)
  async fetchLiveContacts(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      // Get contacts from WhatsApp directly
      console.log(`[FETCH] Fetching live contacts for device ${deviceId}`);

      // Debug: Log available methods
      console.log(
        `[DEBUG] Socket methods: chatModify=${typeof socket.chatModify}, chatFetch=${typeof socket.chatFetch}, chatFind=${typeof socket.chatFind}`
      );

      // Method 1: Try to get contacts from store first
      let contacts = [];
      if (socket.store && socket.store.contacts) {
        const storeContacts = socket.store.contacts;
        const contactEntries =
          storeContacts instanceof Map
            ? Array.from(storeContacts.entries())
            : Object.entries(storeContacts);

        contacts = contactEntries.map(([id, contact]) => ({
          jid: id,
          whatsappName:
            contact.notify || contact.verifiedName || contact.name || "",
          phoneNumber: id.split("@")[0],
          type: id.includes("@g.us"),
          status: contact.status || "",
          pictureUrl: contact.imgUrl || null,
          source: "store",
        }));
        console.log(`[FETCH] Found ${contacts.length} contacts from store`);
      }

      // Method 2: Try alternative approaches if store is empty
      if (contacts.length === 0) {
        console.log(`[FETCH] Store empty, trying alternative methods`);

        // Try to use chatModify to get recent chats
        try {
          if (socket.chatModify && socket.store && socket.store.chats) {
            const storeChats =
              socket.store.chats instanceof Map
                ? Array.from(socket.store.chats.values())
                : Object.values(socket.store.chats);

            contacts = storeChats
              .filter((chat) => !chat.id.includes("@g.us")) // Filter out groups
              .map((chat) => ({
                jid: chat.id,
                whatsappName: chat.name || chat.id.split("@")[0],
                phoneNumber: chat.id.split("@")[0],
                type: false,
                status: "",
                pictureUrl: null,
                source: "chats_store",
                lastMessageTime: chat.conversationTimestamp
                  ? new Date(chat.conversationTimestamp)
                  : null,
              }));
            console.log(
              `[FETCH] Found ${contacts.length} contacts from chat store`
            );
          }
        } catch (chatError) {
          console.log(
            `[FETCH] Chat-based contact fetch failed: ${chatError.message}`
          );
        }
      }

      console.log(
        `[FETCH] Total contacts found: ${contacts.length} for device ${deviceId}`
      );
      return contacts;
    } catch (error) {
      console.error(
        `Error fetching live contacts for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to fetch live contacts: ${error.message}`);
    }
  }

  async fetchLiveChats(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(`[FETCH] Fetching live chats for device ${deviceId}`);

      let chats = [];

      // Method 1: Try from store first
      if (socket.store && socket.store.chats) {
        let storeChats;
        if (
          socket.store.chats.array &&
          typeof socket.store.chats.array === "function"
        ) {
          storeChats = socket.store.chats.array();
        } else if (socket.store.chats instanceof Map) {
          storeChats = Array.from(socket.store.chats.values());
        } else if (typeof socket.store.chats === "object") {
          storeChats = Object.values(socket.store.chats);
        }

        if (storeChats && storeChats.length > 0) {
          chats = storeChats.map((chat) => ({
            jid: chat.id,
            whatsappName: chat.name || chat.subject || "",
            phoneNumber: chat.id.split("@")[0],
            type: chat.id.includes("@g.us") ? "group" : "individual",
            unreadCount: chat.unreadCount || 0,
            timestamp: chat.conversationTimestamp
              ? new Date(chat.conversationTimestamp)
              : null,
            isReadOnly: chat.readOnly || false,
            isMuted: chat.mute > 0,
            lastMessageTimestamp: chat.lastMessageRecvTimestamp
              ? new Date(chat.lastMessageRecvTimestamp)
              : null,
            source: "store",
          }));
          console.log(`[FETCH] Found ${chats.length} chats from store`);
        }
      }

      // Method 2: Try to trigger chat list fetch using available methods
      if (chats.length === 0) {
        console.log(
          `[FETCH] Store empty, trying to fetch using available methods`
        );

        // Try using message history to discover chats
        try {
          // Send a query to get latest messages which should populate the store
          if (socket.query) {
            console.log(
              `[FETCH] Trying to use socket.query to populate chat store`
            );
            await socket.query({
              tag: "iq",
              attrs: { type: "get", xmlns: "w:chat" },
            });
          }
        } catch (queryError) {
          console.log(`[FETCH] Query method failed: ${queryError.message}`);
        }

        // Check store again after potential population
        if (socket.store && socket.store.chats) {
          let storeChats;
          if (
            socket.store.chats.array &&
            typeof socket.store.chats.array === "function"
          ) {
            storeChats = socket.store.chats.array();
          } else if (socket.store.chats instanceof Map) {
            storeChats = Array.from(socket.store.chats.values());
          } else if (typeof socket.store.chats === "object") {
            storeChats = Object.values(socket.store.chats);
          }

          if (storeChats && storeChats.length > 0) {
            chats = storeChats.map((chat) => ({
              jid: chat.id,
              whatsappName: chat.name || chat.subject || "",
              phoneNumber: chat.id.split("@")[0],
              type: chat.id.includes("@g.us") ? "group" : "individual",
              unreadCount: chat.unreadCount || 0,
              timestamp: chat.conversationTimestamp
                ? new Date(chat.conversationTimestamp)
                : null,
              isReadOnly: chat.readOnly || false,
              isMuted: false,
              lastMessageTimestamp: null,
              source: "post_query",
            }));
            console.log(`[FETCH] Found ${chats.length} chats after query`);
          }
        }
      }

      console.log(
        `[FETCH] Total chats found: ${chats.length} for device ${deviceId}`
      );
      return chats;
    } catch (error) {
      console.error(`Error fetching live chats for device ${deviceId}:`, error);
      throw new Error(`Failed to fetch live chats: ${error.message}`);
    }
  }

  async fetchLiveGroups(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(`[FETCH] Fetching live groups for device ${deviceId}`);

      let groups = [];

      // Method 1: Get groups from chats
      const allChats = await this.fetchLiveChats(deviceId);
      groups = allChats.filter((chat) => chat.type === true); // Groups have type: true

      // Method 2: Try to get additional group info
      for (let group of groups) {
        try {
          const groupMetadata = await socket.groupMetadata(group.jid);
          group.groupName = groupMetadata.subject;
          group.groupCreator = groupMetadata.owner;
          group.creationTimestamp = new Date(groupMetadata.creation * 1000);
          group.memberCount = groupMetadata.size;
          group.description = groupMetadata.desc;
        } catch (metaError) {
          console.log(
            `[FETCH] Could not get metadata for group ${group.jid}: ${metaError.message}`
          );
        }
      }

      console.log(
        `[FETCH] Found ${groups.length} groups for device ${deviceId}`
      );
      return groups;
    } catch (error) {
      console.error(
        `Error fetching live groups for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to fetch live groups: ${error.message}`);
    }
  }

  async fetchGroupMembersDetailed(deviceId, groupId) {
    if (!groupId.endsWith("@g.us")) {
      throw new Error("Invalid group ID format");
    }

    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(`[FETCH] Fetching group members for ${groupId}`);

      const groupMetadata = await socket.groupMetadata(groupId);

      const members = await Promise.all(
        groupMetadata.participants.map(async (participant) => {
          let memberInfo = {
            jid: participant.id,
            phoneNumber: participant.id.split("@")[0],
            isAdmin:
              participant.admin === "admin" ||
              participant.admin === "superadmin",
            isSuperAdmin: participant.admin === "superadmin",
            joinedTimestamp: new Date(participant.addedTimestamp * 1000),
          };

          // Try to get additional member info
          try {
            const profilePic = await socket.profilePictureUrl(
              participant.id,
              "image"
            );
            memberInfo.profilePicture = profilePic;
          } catch (ppError) {
            memberInfo.profilePicture = null;
          }

          // Try to get name from contacts
          if (socket.store && socket.store.contacts) {
            const contact = socket.store.contacts.get
              ? socket.store.contacts.get(participant.id)
              : socket.store.contacts[participant.id];

            if (contact) {
              memberInfo.whatsappName =
                contact.notify || contact.verifiedName || contact.name;
            }
          }

          return memberInfo;
        })
      );

      return {
        groupId: groupId,
        groupName: groupMetadata.subject,
        groupCreator: groupMetadata.owner || null,
        creationTimestamp: new Date(groupMetadata.creation * 1000),
        memberCount: groupMetadata.size,
        description: groupMetadata.desc || "",
        members,
      };
    } catch (error) {
      console.error(`Error fetching group members for ${groupId}:`, error);
      throw new Error("Group not found or access denied");
    }
  }

  // Method to refresh/sync WhatsApp data
  async syncWhatsAppData(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(`[SYNC] Starting WhatsApp data sync for device ${deviceId}`);

      const results = {
        contacts: 0,
        chats: 0,
        groups: 0,
        timestamp: new Date(),
      };

      // Method 1: Try to send a message to yourself to generate activity
      try {
        if (socket.user && socket.user.id) {
          const myNumber = socket.user.id;
          console.log(
            `[SYNC] Sending self-message to ${myNumber} to generate chat activity`
          );

          await socket.sendMessage(myNumber, {
            text: `🔄 WhatsApp Sync Test - ${new Date().toISOString()}`,
          });

          // Wait a moment for the message to be processed
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      } catch (selfMessageError) {
        console.log(`[SYNC] Self-message failed: ${selfMessageError.message}`);
      }

      // Method 2: Try to query WhatsApp for chat list
      try {
        if (socket.query) {
          console.log(`[SYNC] Querying WhatsApp for chat data`);
          await socket.query({
            tag: "iq",
            attrs: {
              type: "get",
              xmlns: "w:chat",
              to: "s.whatsapp.net",
            },
          });
        }
      } catch (queryError) {
        console.log(`[SYNC] Query sync failed: ${queryError.message}`);
      }

      // Method 3: Try to get message history which might populate chats
      try {
        if (socket.user && socket.user.id) {
          console.log(
            `[SYNC] Trying to fetch message history to populate store`
          );
          const messages = await socket.fetchMessageHistory(socket.user.id, 10);
          console.log(
            `[SYNC] Fetched ${messages?.length || 0} messages from history`
          );
        }
      } catch (historyError) {
        console.log(`[SYNC] History fetch failed: ${historyError.message}`);
      }

      // Give time for store to be populated
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // Get current data counts
      const contacts = await this.fetchLiveContacts(deviceId);
      const chats = await this.fetchLiveChats(deviceId);
      const groups = await this.fetchLiveGroups(deviceId);

      results.contacts = contacts.length;
      results.chats = chats.length;
      results.groups = groups.length;

      console.log(`[SYNC] Sync complete for device ${deviceId}:`, results);
      return results;
    } catch (error) {
      console.error(
        `Error syncing WhatsApp data for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to sync WhatsApp data: ${error.message}`);
    }
  }

  // Method to get available socket methods for debugging
  async getSocketMethods(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    const methods = {};
    for (const key in socket) {
      if (typeof socket[key] === "function") {
        methods[key] = "function";
      }
    }

    return {
      deviceId,
      socketMethods: methods,
      storeStatus: {
        hasStore: !!socket.store,
        hasContacts: !!(socket.store && socket.store.contacts),
        hasChats: !!(socket.store && socket.store.chats),
        contactsType: socket.store?.contacts
          ? socket.store.contacts instanceof Map
            ? "Map"
            : typeof socket.store.contacts
          : "none",
        chatsType: socket.store?.chats
          ? socket.store.chats instanceof Map
            ? "Map"
            : typeof socket.store.chats
          : "none",
      },
      userInfo: socket.user || null,
    };
  }

  // Direct Baileys API methods (without relying on store)
  async fetchDirectChats(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(
        `[DIRECT] Fetching chats directly using available Baileys methods for device ${deviceId}`
      );

      const chats = [];

      // Method 1: Use fetchMessageHistory with known contacts
      if (socket.user && socket.user.id) {
        const myJid = socket.user.id;
        console.log(`[DIRECT] User JID: ${myJid}`);

        try {
          // Try to get message history for yourself (this should always work)
          const myMessages = await socket.fetchMessageHistory(myJid, 5);
          console.log(
            `[DIRECT] Fetched ${myMessages?.length || 0} messages from self`
          );

          if (myMessages && myMessages.length > 0) {
            chats.push({
              jid: myJid,
              whatsappName: socket.user.name || "Me",
              phoneNumber: myJid.split("@")[0].split(":")[0],
              type: false,
              unreadCount: 0,
              timestamp: new Date(),
              source: "self",
              messageCount: myMessages.length,
            });
          }
        } catch (historyError) {
          console.log(
            `[DIRECT] Message history fetch failed: ${historyError.message}`
          );
        }
      }

      console.log(`[DIRECT] Found ${chats.length} direct chats`);
      return chats;
    } catch (error) {
      console.error(
        `Error fetching direct chats for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to fetch direct chats: ${error.message}`);
    }
  }

  async fetchDirectGroups(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(
        `[DIRECT] Fetching groups directly using groupFetchAllParticipating for device ${deviceId}`
      );

      const groups = [];

      try {
        // Use the groupFetchAllParticipating method
        const participatingGroups = await socket.groupFetchAllParticipating();
        console.log(
          `[DIRECT] Found ${
            Object.keys(participatingGroups || {}).length
          } participating groups`
        );

        for (const [groupId, groupInfo] of Object.entries(
          participatingGroups || {}
        )) {
          groups.push({
            jid: groupId,
            whatsappName: groupInfo.subject || "Unknown Group",
            phoneNumber: groupId.split("@")[0],
            type: true,
            unreadCount: 0,
            timestamp: groupInfo.creation
              ? new Date(groupInfo.creation * 1000)
              : null,
            source: "direct_api",
            memberCount: groupInfo.size || 0,
            groupCreator: groupInfo.owner || null,
            description: groupInfo.desc || "",
          });
        }
      } catch (groupError) {
        console.log(`[DIRECT] Group fetch failed: ${groupError.message}`);
      }

      console.log(`[DIRECT] Found ${groups.length} direct groups`);
      return groups;
    } catch (error) {
      console.error(
        `Error fetching direct groups for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to fetch direct groups: ${error.message}`);
    }
  }

  async fetchDirectContacts(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(`[DIRECT] Fetching contacts directly for device ${deviceId}`);

      const contacts = [];

      // Method 1: Add yourself as a contact
      if (socket.user && socket.user.id) {
        contacts.push({
          jid: socket.user.id,
          whatsappName: socket.user.name || "Me",
          phoneNumber: socket.user.id.split("@")[0].split(":")[0],
          type: false,
          status: "online",
          pictureUrl: null,
          source: "self",
        });
      }

      // Method 2: Get contacts from groups (with rate limiting)
      try {
        const groups = await this.fetchDirectGroups(deviceId);
        console.log(
          `[DIRECT] Processing ${groups.length} groups for contacts (with rate limiting)`
        );

        // Process only first 10 groups to avoid rate limits
        const groupsToProcess = groups.slice(0, 10);
        console.log(
          `[DIRECT] Processing first ${groupsToProcess.length} groups to avoid rate limits`
        );

        for (let i = 0; i < groupsToProcess.length; i++) {
          const group = groupsToProcess[i];

          if (group.jid && group.jid.endsWith("@g.us")) {
            try {
              // Add delay between requests to avoid rate limiting
              if (i > 0) {
                await new Promise((resolve) => setTimeout(resolve, 2000)); // 2 second delay
              }

              console.log(
                `[DIRECT] Getting metadata for group ${group.whatsappName} (${
                  i + 1
                }/${groupsToProcess.length})`
              );
              const groupMetadata = await socket.groupMetadata(group.jid);

              if (groupMetadata.participants) {
                for (const participant of groupMetadata.participants) {
                  // Don't add duplicates or groups
                  if (
                    !participant.id.includes("@g.us") &&
                    !contacts.some((c) => c.jid === participant.id)
                  ) {
                    contacts.push({
                      jid: participant.id,
                      whatsappName: participant.id.split("@")[0].split(":")[0],
                      phoneNumber: participant.id.split("@")[0].split(":")[0],
                      type: false,
                      status: "",
                      pictureUrl: null,
                      source: `group_${group.whatsappName}`,
                      isAdmin:
                        participant.admin === "admin" ||
                        participant.admin === "superadmin",
                    });
                  }
                }
              }
            } catch (metaError) {
              if (metaError.message.includes("rate-overlimit")) {
                console.log(
                  `[DIRECT] Rate limit hit for group ${group.whatsappName}, waiting 10 seconds...`
                );
                await new Promise((resolve) => setTimeout(resolve, 10000)); // Wait 10 seconds
                // Retry once
                try {
                  const groupMetadata = await socket.groupMetadata(group.jid);
                  if (groupMetadata.participants) {
                    for (const participant of groupMetadata.participants) {
                      if (
                        !participant.id.includes("@g.us") &&
                        !contacts.some((c) => c.jid === participant.id)
                      ) {
                        contacts.push({
                          jid: participant.id,
                          whatsappName: participant.id
                            .split("@")[0]
                            .split(":")[0],
                          phoneNumber: participant.id
                            .split("@")[0]
                            .split(":")[0],
                          type: false,
                          status: "",
                          pictureUrl: null,
                          source: `group_${group.whatsappName}`,
                          isAdmin:
                            participant.admin === "admin" ||
                            participant.admin === "superadmin",
                        });
                      }
                    }
                  }
                } catch (retryError) {
                  console.log(
                    `[DIRECT] Retry failed for group ${group.jid}: ${retryError.message}`
                  );
                  break; // Stop processing if retry fails
                }
              } else {
                console.log(
                  `[DIRECT] Failed to get metadata for group ${group.jid}: ${metaError.message}`
                );
              }
            }
          }
        }
      } catch (groupContactError) {
        console.log(
          `[DIRECT] Failed to extract contacts from groups: ${groupContactError.message}`
        );
      }

      console.log(`[DIRECT] Found ${contacts.length} direct contacts`);
      return contacts;
    } catch (error) {
      console.error(
        `Error fetching direct contacts for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to fetch direct contacts: ${error.message}`);
    }
  }

  // Optimized quick sync method with rate limiting
  async quickSyncLimited(deviceId) {
    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(
        `[QUICK_SYNC_LIMITED] Starting limited quick sync for device ${deviceId}`
      );

      const results = {
        method: "direct_api_limited",
        contacts: 0,
        chats: 0,
        groups: 0,
        timestamp: new Date(),
        userInfo: socket.user || null,
        note: "Limited to avoid rate limits - processing first 10 groups only",
      };

      // Get data using rate-limited methods
      const [groups, chats] = await Promise.all([
        this.fetchDirectGroups(deviceId),
        this.fetchDirectChats(deviceId),
      ]);

      // Get contacts separately to handle rate limiting properly
      const contacts = await this.fetchDirectContacts(deviceId);

      results.contacts = contacts.length;
      results.chats = chats.length;
      results.groups = groups.length;

      console.log(
        `[QUICK_SYNC_LIMITED] Limited sync complete for device ${deviceId}:`,
        results
      );
      return { results, data: { contacts, chats, groups } };
    } catch (error) {
      console.error(
        `Error in limited quick sync for device ${deviceId}:`,
        error
      );
      throw new Error(`Failed to perform limited quick sync: ${error.message}`);
    }
  }

  // Selective group metadata (no rate limits)
  async getGroupMembersSelective(deviceId, groupId) {
    if (!groupId.endsWith("@g.us")) {
      throw new Error("Invalid group ID format");
    }

    const { device, socket } = await this.validateConnection(deviceId);

    try {
      console.log(
        `[SELECTIVE] Fetching members for specific group: ${groupId}`
      );

      const groupMetadata = await socket.groupMetadata(groupId);

      const members = await Promise.all(
        groupMetadata.participants.map(async (participant) => {
          let memberInfo = {
            jid: participant.id,
            phoneNumber: participant.id.split("@")[0].split(":")[0],
            isAdmin:
              participant.admin === "admin" ||
              participant.admin === "superadmin",
            isSuperAdmin: participant.admin === "superadmin",
            joinedTimestamp: new Date(participant.addedTimestamp * 1000),
          };

          // Try to get additional member info
          try {
            const profilePic = await socket.profilePictureUrl(
              participant.id,
              "image"
            );
            memberInfo.profilePicture = profilePic;
          } catch (ppError) {
            memberInfo.profilePicture = null;
          }

          // Try to get name from contacts
          if (socket.store && socket.store.contacts) {
            const contact = socket.store.contacts.get
              ? socket.store.contacts.get(participant.id)
              : socket.store.contacts[participant.id];

            if (contact) {
              memberInfo.whatsappName =
                contact.notify || contact.verifiedName || contact.name;
            }
          }

          return memberInfo;
        })
      );

      return {
        groupId: groupId,
        groupName: groupMetadata.subject,
        groupCreator: groupMetadata.owner || null,
        creationTimestamp: new Date(groupMetadata.creation * 1000),
        memberCount: groupMetadata.size,
        description: groupMetadata.desc || "",
        members,
      };
    } catch (error) {
      console.error(`Error fetching group members for ${groupId}:`, error);
      throw new Error("Group not found or access denied");
    }
  }

  // Save contacts to database
  async saveContactsToDatabase(deviceId, contacts) {
    try {
      console.log(
        `[DB_SAVE] Saving ${contacts.length} contacts to database for device ${deviceId}`
      );

      const ContactData = require("../models/ContactData");
      const savedContacts = [];

      for (const contact of contacts) {
        try {
          const [contactRecord, created] = await ContactData.findOrCreate({
            where: {
              deviceId: deviceId,
              jid: contact.jid,
            },
            defaults: {
              deviceId: deviceId,
              jid: contact.jid,
              whatsappName: contact.whatsappName || "",
              phoneNumber: contact.phoneNumber || "",
              isGroup: contact.type || false,
              source: contact.source || "direct_fetch",
            },
          });

          if (!created) {
            // Update existing record
            await contactRecord.update({
              whatsappName: contact.whatsappName || contactRecord.whatsappName,
              phoneNumber: contact.phoneNumber || contactRecord.phoneNumber,
              source: contact.source || contactRecord.source,
            });
          }

          savedContacts.push(contactRecord);
        } catch (contactError) {
          console.log(
            `[DB_SAVE] Failed to save contact ${contact.jid}: ${contactError.message}`
          );
        }
      }

      console.log(
        `[DB_SAVE] Successfully saved ${savedContacts.length} contacts to database`
      );
      return savedContacts;
    } catch (error) {
      console.error(`Error saving contacts to database:`, error);
      throw new Error(`Failed to save contacts: ${error.message}`);
    }
  }

  // Fetch and save contacts
  async fetchAndSaveContacts(deviceId, saveToDb = false) {
    try {
      const contacts = await this.fetchDirectContacts(deviceId);

      if (saveToDb) {
        const savedContacts = await this.saveContactsToDatabase(
          deviceId,
          contacts
        );
        return {
          fetched: contacts,
          saved: savedContacts,
          message: `Fetched ${contacts.length} contacts, saved ${savedContacts.length} to database`,
        };
      }

      return {
        fetched: contacts,
        message: `Fetched ${contacts.length} contacts (not saved to database)`,
      };
    } catch (error) {
      throw new Error(`Failed to fetch and save contacts: ${error.message}`);
    }
  }

  // Fetch real contacts and save to database
  async fetchAndSaveRealContacts(deviceId, saveToDb = false) {
    try {
      const result = await this.fetchRealWhatsAppContacts(deviceId);
      const contacts = result.contacts || [];

      if (saveToDb && contacts.length > 0) {
        const savedContacts = await this.saveContactsToDatabase(
          deviceId,
          contacts
        );
        return {
          fetched: contacts,
          saved: savedContacts,
          debug: result.debug,
          message: `Fetched ${contacts.length} real contacts, saved ${savedContacts.length} to database`,
          note: "These are contacts from your message history and recent chats, not your full contact list",
        };
      }

      return {
        fetched: contacts,
        debug: result.debug,
        message: `Fetched ${contacts.length} real contacts (not saved to database)`,
        note: "These are contacts from your message history and recent chats, not your full contact list",
      };
    } catch (error) {
      throw new Error(
        `Failed to fetch and save real contacts: ${error.message}`
      );
    }
  }

  // Get contacts from messaging history using the proper Baileys method
  async fetchContactsFromMessagingHistory(deviceId) {
    try {
      const device = this.devices.get(deviceId);
      if (!device || !device.whatsapp) {
        throw new Error("Device not connected");
      }

      console.log(
        `[MESSAGING-HISTORY] Fetching contacts from messaging history for device ${deviceId}`
      );

      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          console.log(
            `[MESSAGING-HISTORY] Timeout - no messaging history received`
          );
          resolve([]); // Return empty array instead of rejecting
        }, 15000); // 15 second timeout

        let contactsCollected = [];
        let eventHandled = false;

        // Listen for messaging history events with proper data structure
        const historyHandler = ({
          chats: newChats,
          contacts: newContacts,
          messages: newMessages,
          syncType,
        }) => {
          if (eventHandled) return;

          console.log(
            `[MESSAGING-HISTORY] Received messaging history data - syncType: ${syncType}`
          );
          console.log(
            `[MESSAGING-HISTORY] Chats: ${newChats?.length || 0}, Contacts: ${
              newContacts?.length || 0
            }, Messages: ${newMessages?.length || 0}`
          );

          if (newContacts && newContacts.length > 0) {
            // Filter for individual contacts (not groups)
            const individualContacts = newContacts.filter(
              (contact) => contact.id && contact.id.endsWith("@s.whatsapp.net")
            );

            console.log(
              `[MESSAGING-HISTORY] Found ${individualContacts.length} individual contacts from ${newContacts.length} total contacts`
            );
            contactsCollected = individualContacts;

            eventHandled = true;
            clearTimeout(timeout);
            device.whatsapp.ev.off("messaging-history.set", historyHandler);
            resolve(contactsCollected);
          }
        };

        device.whatsapp.ev.on("messaging-history.set", historyHandler);

        // Try to trigger on-demand history sync using fetchMessageHistory
        device.whatsapp
          .fetchMessageHistory(50)
          .then((result) => {
            console.log(
              `[MESSAGING-HISTORY] fetchMessageHistory completed`,
              result
            );
          })
          .catch((error) => {
            console.log(
              `[MESSAGING-HISTORY] fetchMessageHistory failed: ${error.message}`
            );

            // Fallback: try other methods
            Promise.all([
              device.whatsapp
                .chatList(50)
                .catch((e) =>
                  console.log(
                    `[MESSAGING-HISTORY] chatList failed: ${e.message}`
                  )
                ),
              device.whatsapp
                .resyncAppState(["chats", "contacts"])
                .catch((e) =>
                  console.log(
                    `[MESSAGING-HISTORY] resyncAppState failed: ${e.message}`
                  )
                ),
            ]).catch((err) =>
              console.log(
                `[MESSAGING-HISTORY] All fallback methods failed: ${err.message}`
              )
            );
          });
      });
    } catch (error) {
      throw new Error(
        `Failed to fetch contacts from messaging history: ${error.message}`
      );
    }
  }

  // Get contacts from contact list using the method from GitHub issue #266
  async fetchContactsFromContactList(deviceId) {
    try {
      const device = this.devices.get(deviceId);
      if (!device || !device.whatsapp) {
        throw new Error("Device not connected");
      }

      console.log(
        `[CONTACTS-UPSERT] Fetching contacts from contact list for device ${deviceId}`
      );

      return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
          console.log(
            `[CONTACTS-UPSERT] Timeout - contact saving may be disabled`
          );
          resolve([]); // Return empty array if no contacts received
        }, 8000); // 8 second timeout

        let contactsReceived = false;

        // Listen for contacts upsert events
        const contactHandler = async (contacts) => {
          if (contactsReceived) return;

          console.log(
            `[CONTACTS-UPSERT] Received ${contacts.length} contacts from contact list`
          );

          contactsReceived = true;
          clearTimeout(timeout);
          device.whatsapp.ev.off("contacts.upsert", contactHandler);
          resolve(contacts);
        };

        device.whatsapp.ev.on("contacts.upsert", contactHandler);

        // Try to trigger contact sync
        device.whatsapp.resyncAppState(["contacts"]).catch((error) => {
          console.log(
            `[CONTACTS-UPSERT] Failed to trigger contact sync: ${error.message}`
          );
        });

        console.log(`[CONTACTS-UPSERT] Waiting for contacts.upsert event...`);
      });
    } catch (error) {
      throw new Error(
        `Failed to fetch contacts from contact list: ${error.message}`
      );
    }
  }

  // Alternative method: Extract contacts from recent chats using fetchMessageHistory
  async fetchContactsFromRecentChats(deviceId) {
    try {
      const device = await Device.findByPk(deviceId);
      if (!device) {
        throw new Error("Device not found");
      }

      const session = this.sessions.get(device.sessionId);
      if (!session) {
        throw new Error("Device is not connected to WhatsApp");
      }

      console.log(
        `[RECENT-CHATS] Fetching contacts from recent chats for device ${deviceId} (session: ${device.sessionId})`
      );

      // Use fetchMessageHistory to get recent message data with better error handling
      console.log(
        `[RECENT-CHATS] Using fetchMessageHistory to get recent contacts`
      );

      let historyResult;
      try {
        historyResult = await session.fetchMessageHistory(50);
        console.log(
          `[RECENT-CHATS] fetchMessageHistory result type:`,
          typeof historyResult
        );
      } catch (fetchError) {
        console.log(
          `[RECENT-CHATS] fetchMessageHistory failed:`,
          fetchError.message
        );
        return []; // Return empty array if fetchMessageHistory fails
      }

      let contacts = [];

      // Safely extract contacts from the history result
      if (historyResult && typeof historyResult === "object") {
        console.log(`[RECENT-CHATS] Processing history result...`);

        // Handle chats if they exist
        if (historyResult.chats && Array.isArray(historyResult.chats)) {
          console.log(
            `[RECENT-CHATS] Found ${historyResult.chats.length} chats in history`
          );

          // Filter for individual contacts (not groups) with defensive checks
          const individualChats = historyResult.chats.filter((chat) => {
            // Defensive checks to prevent undefined errors
            if (!chat || typeof chat !== "object") {
              return false;
            }

            const isIndividual =
              chat.id &&
              typeof chat.id === "string" &&
              chat.id.endsWith("@s.whatsapp.net") &&
              !chat.id.includes("@g.us");

            if (isIndividual) {
              console.log(
                `[RECENT-CHATS] Found individual chat: ${chat.id} - ${
                  chat.name || "No name"
                }`
              );
            }
            return isIndividual;
          });

          console.log(
            `[RECENT-CHATS] Found ${individualChats.length} individual chats`
          );

          // Convert chat info to contact format with defensive mapping
          const chatContacts = individualChats.map((chat) => ({
            id: chat.id,
            name: chat.name || chat.notify || "Unknown",
            notify: chat.notify || "",
            lastMessageTime: chat.conversationTimestamp || null,
            unreadCount: chat.unreadCount || 0,
            source: "recent_chats",
          }));

          contacts.push(...chatContacts);
        }

        // Handle direct contacts if they exist
        if (historyResult.contacts && Array.isArray(historyResult.contacts)) {
          console.log(
            `[RECENT-CHATS] Found ${historyResult.contacts.length} contacts in history`
          );

          const individualContacts = historyResult.contacts.filter(
            (contact) => {
              // Defensive checks
              return (
                contact &&
                typeof contact === "object" &&
                contact.id &&
                typeof contact.id === "string" &&
                contact.id.endsWith("@s.whatsapp.net")
              );
            }
          );

          console.log(
            `[RECENT-CHATS] Found ${individualContacts.length} individual contacts`
          );

          // Add contacts that aren't already in the list
          individualContacts.forEach((contact) => {
            if (!contacts.find((c) => c.id === contact.id)) {
              contacts.push({
                id: contact.id,
                name:
                  contact.name ||
                  contact.notify ||
                  contact.verifiedName ||
                  "Unknown",
                notify: contact.notify || "",
                verifiedName: contact.verifiedName || "",
                status: contact.status || "",
                lastMessageTime: null,
                unreadCount: 0,
                source: "recent_contacts",
              });
            }
          });
        }
      }

      console.log(`[RECENT-CHATS] Total contacts found: ${contacts.length}`);
      return contacts;
    } catch (error) {
      console.log(`[RECENT-CHATS] Error: ${error.message}`);
      throw new Error(
        `Failed to fetch contacts from recent chats: ${error.message}`
      );
    }
  }

  // New method: Use fetchMessageHistory for on-demand contact fetching
  async fetchContactsFromMessageHistory(deviceId) {
    try {
      const device = await Device.findByPk(deviceId);
      if (!device) {
        throw new Error("Device not found");
      }

      const session = this.sessions.get(device.sessionId);
      if (!session) {
        throw new Error("Device is not connected to WhatsApp");
      }

      console.log(
        `[MESSAGE-HISTORY] Using fetchMessageHistory for device ${deviceId} (session: ${device.sessionId})`
      );

      // Check if fetchMessageHistory method exists
      if (typeof session.fetchMessageHistory !== "function") {
        console.log(
          `[MESSAGE-HISTORY] fetchMessageHistory method not available`
        );
        return [];
      }

      // Use the on-demand history sync function with better error handling
      console.log(`[MESSAGE-HISTORY] Calling fetchMessageHistory(100)...`);
      const historyResult = await session.fetchMessageHistory(100);

      console.log(`[MESSAGE-HISTORY] Raw result type:`, typeof historyResult);
      console.log(
        `[MESSAGE-HISTORY] Raw result:`,
        JSON.stringify(historyResult, null, 2).substring(0, 500) + "..."
      );

      // Handle different possible return formats
      let contacts = [];

      if (Array.isArray(historyResult)) {
        console.log(
          `[MESSAGE-HISTORY] Result is array with ${historyResult.length} items`
        );
        // If it's an array, extract contacts from each item
        historyResult.forEach((item, index) => {
          if (item && typeof item === "object") {
            console.log(
              `[MESSAGE-HISTORY] Item ${index} keys:`,
              Object.keys(item)
            );
            if (item.contacts && Array.isArray(item.contacts)) {
              contacts.push(...item.contacts);
            }
          }
        });
      } else if (historyResult && typeof historyResult === "object") {
        console.log(
          `[MESSAGE-HISTORY] Result is object with keys:`,
          Object.keys(historyResult)
        );
        if (historyResult.contacts && Array.isArray(historyResult.contacts)) {
          contacts = historyResult.contacts;
        }
      }

      if (contacts.length > 0) {
        console.log(
          `[MESSAGE-HISTORY] Found ${contacts.length} total contacts, filtering for individuals...`
        );

        const individualContacts = contacts.filter((contact) => {
          // More defensive filtering
          return (
            contact &&
            typeof contact === "object" &&
            contact.id &&
            typeof contact.id === "string" &&
            contact.id.endsWith("@s.whatsapp.net")
          );
        });

        console.log(
          `[MESSAGE-HISTORY] Found ${individualContacts.length} individual contacts from message history`
        );
        return individualContacts;
      }

      console.log(`[MESSAGE-HISTORY] No contacts found in result`);
      return [];
    } catch (error) {
      console.log(
        `[MESSAGE-HISTORY] fetchMessageHistory failed: ${error.message}`
      );
      console.log(
        `[MESSAGE-HISTORY] Error stack:`,
        error.stack?.substring(0, 300) + "..."
      );
      return [];
    }
  }

  // Combine all methods to get comprehensive contact list
  async fetchRealWhatsAppContacts(deviceId) {
    try {
      console.log(
        `[REAL-CONTACTS] Starting comprehensive contact fetch for device ${deviceId}`
      );

      const results = {
        messagingHistory: [],
        contactList: [],
        recentChats: [],
        messageHistory: [],
        combined: [],
        sources: [],
      };

      // Method 1: Try the on-demand fetchMessageHistory first (most reliable)
      try {
        results.messageHistory = await this.fetchContactsFromMessageHistory(
          deviceId
        );
        if (results.messageHistory.length > 0) {
          results.sources.push("message-history");
          console.log(
            `[REAL-CONTACTS] Got ${results.messageHistory.length} contacts from message history`
          );
        }
      } catch (error) {
        console.log(`[REAL-CONTACTS] Message history failed: ${error.message}`);
      }

      // Method 2: Try to get contacts from messaging history events
      try {
        results.messagingHistory = await this.fetchContactsFromMessagingHistory(
          deviceId
        );
        if (results.messagingHistory.length > 0) {
          results.sources.push("messaging-history-events");
          console.log(
            `[REAL-CONTACTS] Got ${results.messagingHistory.length} contacts from messaging history events`
          );
        }
      } catch (error) {
        console.log(
          `[REAL-CONTACTS] Messaging history events failed: ${error.message}`
        );
      }

      // Method 3: Try to get contacts from contact list events
      try {
        results.contactList = await this.fetchContactsFromContactList(deviceId);
        if (results.contactList.length > 0) {
          results.sources.push("contacts-upsert");
          console.log(
            `[REAL-CONTACTS] Got ${results.contactList.length} contacts from contact list`
          );
        }
      } catch (error) {
        console.log(`[REAL-CONTACTS] Contact list failed: ${error.message}`);
      }

      // Method 4: Fallback - Get contacts from recent chats
      try {
        results.recentChats = await this.fetchContactsFromRecentChats(deviceId);
        if (results.recentChats.length > 0) {
          results.sources.push("recent-chats");
          console.log(
            `[REAL-CONTACTS] Got ${results.recentChats.length} contacts from recent chats`
          );
        }
      } catch (error) {
        console.log(`[REAL-CONTACTS] Recent chats failed: ${error.message}`);
      }

      // Combine and deduplicate contacts
      const allContacts = [
        ...results.messageHistory,
        ...results.messagingHistory,
        ...results.contactList,
        ...results.recentChats,
      ];
      const contactMap = new Map();

      allContacts.forEach((contact) => {
        if (contact.id && !contactMap.has(contact.id)) {
          const sourceList = [];
          if (results.messageHistory.find((c) => c.id === contact.id))
            sourceList.push("message-history");
          if (results.messagingHistory.find((c) => c.id === contact.id))
            sourceList.push("messaging-history-events");
          if (results.contactList.find((c) => c.id === contact.id))
            sourceList.push("contact-list");
          if (results.recentChats.find((c) => c.id === contact.id))
            sourceList.push("recent-chats");

          contactMap.set(contact.id, {
            id: contact.id,
            name:
              contact.name ||
              contact.notify ||
              contact.verifiedName ||
              "Unknown",
            notify: contact.notify,
            verifiedName: contact.verifiedName,
            imgUrl: contact.imgUrl,
            status: contact.status,
            lastMessageTime: contact.lastMessageTime,
            unreadCount: contact.unreadCount,
            source: sourceList.join(", "),
          });
        }
      });

      results.combined = Array.from(contactMap.values());

      console.log(
        `[REAL-CONTACTS] Final result: ${
          results.combined.length
        } unique contacts from sources: ${results.sources.join(", ")}`
      );

      // Return detailed results for debugging
      return {
        contacts: results.combined,
        debug: {
          totalSources: results.sources.length,
          sources: results.sources,
          counts: {
            messageHistory: results.messageHistory.length,
            messagingHistoryEvents: results.messagingHistory.length,
            contactList: results.contactList.length,
            recentChats: results.recentChats.length,
            combined: results.combined.length,
          },
        },
      };
    } catch (error) {
      throw new Error(
        `Failed to fetch real WhatsApp contacts: ${error.message}`
      );
    }
  }

  // Debug method to test chatList
  async testChatList(deviceId) {
    try {
      const device = await Device.findByPk(deviceId);
      if (!device) {
        throw new Error("Device not found");
      }

      const session = this.sessions.get(device.sessionId);
      if (!session) {
        throw new Error("Device is not connected to WhatsApp");
      }

      console.log(
        `[TEST-CHATLIST] Testing chatList for device ${deviceId} (session: ${device.sessionId})`
      );

      // Show available methods on session
      const methods = Object.getOwnPropertyNames(session)
        .filter((name) => typeof session[name] === "function")
        .sort();

      console.log(`[TEST-CHATLIST] Available methods:`, methods.slice(0, 20));

      // Try different possible chat methods
      const possibleMethods = [
        "chatList",
        "getChats",
        "fetchChats",
        "getChatList",
        "store",
      ];
      const availableMethods = {};

      for (const method of possibleMethods) {
        availableMethods[method] =
          typeof session[method] === "function"
            ? "function"
            : typeof session[method] === "object"
            ? "object"
            : typeof session[method];
      }

      // Check if store exists and what it contains
      let storeInfo = {};
      if (session.store) {
        storeInfo = {
          type: typeof session.store,
          hasChats: !!session.store.chats,
          chatsType: typeof session.store.chats,
          hasContacts: !!session.store.contacts,
          contactsType: typeof session.store.contacts,
        };
      }

      return {
        availableMethods,
        storeInfo,
        totalMethods: methods.length,
        sampleMethods: methods.slice(0, 20),
      };
    } catch (error) {
      console.log(`[TEST-CHATLIST] Error: ${error.message}`);
      throw error;
    }
  }

  // Save contacts from messaging history to database
  async saveHistoryContactsToDatabase(
    deviceId,
    contacts,
    source = "messaging_history"
  ) {
    try {
      const device = await Device.findByPk(deviceId);
      if (!device) {
        throw new Error("Device not found");
      }

      const savedContacts = [];
      console.log(
        `[SAVE-HISTORY] Saving ${contacts.length} contacts from ${source} for device ${deviceId}`
      );

      for (const contact of contacts) {
        try {
          // Log full contact structure to understand available fields
          console.log(`[SAVE-HISTORY] Processing contact ${contact.id}:`);
          console.log(
            `[SAVE-HISTORY] Full contact data:`,
            JSON.stringify(contact, null, 2)
          );

          // Try multiple name fields with better extraction
          const extractedName =
            contact.name ||
            contact.notify ||
            contact.verifiedName ||
            contact.pushName ||
            contact.displayName ||
            contact.short ||
            contact.fullName ||
            (contact.contact && contact.contact.displayName) ||
            (contact.contact && contact.contact.name) ||
            "Unknown";

          console.log(
            `[SAVE-HISTORY] Extracted name: "${extractedName}" from fields:`,
            {
              name: contact.name,
              notify: contact.notify,
              verifiedName: contact.verifiedName,
              pushName: contact.pushName,
              displayName: contact.displayName,
              short: contact.short,
              fullName: contact.fullName,
            }
          );

          // Create standardized contact data
          const contactData = {
            userId: device.userId, // Add missing userId field
            sessionId: device.sessionId,
            jid: contact.id,
            phoneNumber: contact.id.split("@")[0],
            whatsappName: extractedName,
            type: contact.id.includes("@g.us"), // false for individual contacts
            status: contact.status || "",
            pictureUrl: contact.imgUrl || null,
            source: source,
            sourceDetail: `Real contact from ${source}`,
            lastMessageTime: contact.conversationTimestamp
              ? new Date(contact.conversationTimestamp * 1000)
              : null,
            unreadCount: contact.unreadCount || 0,
            lastUpdated: new Date(),
          };

          // Use upsert to avoid duplicates
          const [savedContact, created] = await ContactData.upsert(
            contactData,
            {
              where: { sessionId: device.sessionId, jid: contact.id },
            }
          );

          savedContacts.push(savedContact);

          if (created) {
            console.log(`[SAVE-HISTORY] Created new contact: ${contact.id}`);
          } else {
            console.log(
              `[SAVE-HISTORY] Updated existing contact: ${contact.id}`
            );
          }
        } catch (contactError) {
          console.error(
            `[SAVE-HISTORY] Error saving contact ${contact.id}:`,
            contactError
          );
        }
      }

      console.log(
        `[SAVE-HISTORY] Successfully processed ${savedContacts.length}/${contacts.length} contacts`
      );
      return savedContacts;
    } catch (error) {
      console.error(`[SAVE-HISTORY] Error saving contacts to database:`, error);
      throw error;
    }
  }

  // Fetch real contacts from database (saved from messaging history)
  async fetchRealContactsFromDatabase(deviceId) {
    try {
      const device = await Device.findByPk(deviceId);
      if (!device) {
        throw new Error("Device not found");
      }

      console.log(
        `[FETCH-DB] Fetching real contacts from database for device ${deviceId}`
      );

      const contacts = await ContactData.findAll({
        where: {
          sessionId: device.sessionId,
          source: {
            [Op.in]: ["messaging_history", "messaging_history_chats"],
          },
          type: false, // Only individual contacts, not groups
        },
        order: [["lastUpdated", "DESC"]],
      });

      console.log(
        `[FETCH-DB] Found ${contacts.length} real contacts in database`
      );

      return contacts.map((contact) => ({
        id: contact.jid,
        name: contact.whatsappName || "Unknown",
        notify: contact.whatsappName,
        phoneNumber: contact.phoneNumber,
        status: contact.status,
        pictureUrl: contact.pictureUrl,
        lastMessageTime: contact.lastMessageTime,
        unreadCount: contact.unreadCount,
        source: contact.source,
        sourceDetail: contact.sourceDetail,
        lastUpdated: contact.lastUpdated,
      }));
    } catch (error) {
      console.error(`[FETCH-DB] Error fetching contacts from database:`, error);
      throw error;
    }
  }

  /**
   * Create and manage data store for a session (database-backed with minimal memory cache)
   */
  createDataStore(sessionId) {
    if (this.stores.has(sessionId)) {
      return this.stores.get(sessionId);
    }

    console.log(
      `[BAILEYS-STORE] Creating custom data store for session ${sessionId}`
    );

    // Custom in-memory store implementation for Baileys versions that don't have makeInMemoryStore
    const store = {
      contacts: {},
      chats: new Map(),
      messages: new Map(),

      // Bind method to listen to socket events (following Baileys pattern)
      bind: (ev) => {
        console.log(`[BAILEYS-STORE] Binding event listeners for ${sessionId}`);

        // Debug: Log contacts/chats events to see what's actually being emitted
        const originalEmit = ev.emit;
        ev.emit = function (event, ...args) {
          if (event.startsWith("contacts.") || event.startsWith("chats.")) {
            console.log(
              `[BAILEYS-DEBUG] *** CONTACTS/CHATS EVENT ***: ${event} with ${args.length} arguments`
            );
            if (event === "contacts.set" || event === "contacts.upsert") {
              const contactCount = args[0] ? Object.keys(args[0]).length : 0;
              console.log(
                `[BAILEYS-DEBUG] Contacts event has ${contactCount} contacts`
              );
            }
            if (event === "chats.set" || event === "chats.upsert") {
              const chatCount = args[0] ? args[0].length : 0;
              console.log(`[BAILEYS-DEBUG] Chats event has ${chatCount} chats`);
            }
          }
          return originalEmit.apply(this, arguments);
        };

        // Listen for contacts updates and save directly to database
        ev.on("contacts.upsert", async (contacts) => {
          console.log(
            `[BAILEYS-STORE] Received ${contacts.length} contacts upsert - saving to database`
          );

          try {
            // Get device info for this session
            const device = await Device.findOne({ where: { sessionId } });
            if (device) {
              // Filter for individual contacts only (not groups)
              const individualContacts = contacts.filter(
                (contact) =>
                  contact.id &&
                  contact.id.endsWith("@s.whatsapp.net") &&
                  !contact.id.includes("@g.us")
              );

              if (individualContacts.length > 0) {
                console.log(
                  `[BAILEYS-STORE] Saving ${individualContacts.length} individual contacts to database`
                );

                // Save to new Contact table
                await this.saveContactsToBaileysTable(
                  device,
                  individualContacts,
                  "contacts_upsert"
                );

                console.log(
                  `[BAILEYS-STORE] Successfully saved contacts from upsert event`
                );
              }

              // Still keep a minimal reference in memory for quick lookups (just IDs)
              individualContacts.forEach((contact) => {
                store.contacts[contact.id] = {
                  id: contact.id,
                  name: contact.name || contact.notify || "Unknown",
                  lastUpdated: new Date(),
                };
              });
            }
          } catch (error) {
            console.error(
              `[BAILEYS-STORE] Error saving contacts upsert to database:`,
              error
            );
            // Fallback to memory storage if database save fails
            contacts.forEach((contact) => {
              store.contacts[contact.id] = {
                ...store.contacts[contact.id],
                ...contact,
                lastUpdated: new Date(),
              };
            });
          }
        });

        // Listen for contacts set (initial load) and save to database
        ev.on("contacts.set", async ({ contacts }) => {
          console.log(
            `[BAILEYS-STORE] Received ${contacts.length} contacts set - saving to database`
          );

          try {
            // Get device info for this session
            const device = await Device.findOne({ where: { sessionId } });
            if (device) {
              // Filter for individual contacts only (not groups)
              const individualContacts = contacts.filter(
                (contact) =>
                  contact.id &&
                  contact.id.endsWith("@s.whatsapp.net") &&
                  !contact.id.includes("@g.us")
              );

              if (individualContacts.length > 0) {
                console.log(
                  `[BAILEYS-STORE] Saving ${individualContacts.length} individual contacts to database`
                );

                // Save to new Contact table
                await this.saveContactsToBaileysTable(
                  device,
                  individualContacts,
                  "contacts_set"
                );

                console.log(
                  `[BAILEYS-STORE] Successfully saved contacts from set event`
                );
              }

              // Keep minimal reference in memory for quick lookups
              individualContacts.forEach((contact) => {
                store.contacts[contact.id] = {
                  id: contact.id,
                  name: contact.name || contact.notify || "Unknown",
                  lastUpdated: new Date(),
                };
              });
            }
          } catch (error) {
            console.error(
              `[BAILEYS-STORE] Error saving contacts set to database:`,
              error
            );
            // Fallback to memory storage if database save fails
            contacts.forEach((contact) => {
              store.contacts[contact.id] = {
                ...contact,
                lastUpdated: new Date(),
              };
            });
          }
        });

        // Listen for contacts updates (real-time updates)
        ev.on("contacts.update", async (contacts) => {
          console.log(
            `[CONTACT-TABLE] Received ${contacts.length} contacts update - saving to database`
          );

          try {
            // Get device info for this session
            const device = await Device.findOne({ where: { sessionId } });
            if (device) {
              // Filter for individual contacts only (not groups)
              const individualContacts = contacts.filter(
                (contact) =>
                  contact.id &&
                  contact.id.endsWith("@s.whatsapp.net") &&
                  !contact.id.includes("@g.us")
              );

              if (individualContacts.length > 0) {
                console.log(
                  `[CONTACT-TABLE] Saving ${individualContacts.length} individual contacts to database`
                );

                // Save to new Contact table
                await this.saveContactsToBaileysTable(
                  device,
                  individualContacts,
                  "contacts_update"
                );

                console.log(
                  `[CONTACT-TABLE] Successfully saved contacts from update event`
                );
              }

              // Still keep a minimal reference in memory for quick lookups (just IDs)
              individualContacts.forEach((contact) => {
                store.contacts[contact.id] = {
                  id: contact.id,
                  name: contact.name || contact.notify || "Unknown",
                  lastUpdated: new Date(),
                };
              });
            }
          } catch (error) {
            console.error(
              `[CONTACT-TABLE] Error saving contacts update to database:`,
              error
            );
            // Fallback to memory storage if database save fails
            contacts.forEach((contact) => {
              store.contacts[contact.id] = {
                ...store.contacts[contact.id],
                ...contact,
                lastUpdated: new Date(),
              };
            });
          }
        });

        // Listen for chats updates and save to database
        ev.on("chats.upsert", async (chats) => {
          console.log(
            `[BAILEYS-STORE] Received ${chats.length} chats upsert - saving to database`
          );

          try {
            // Get device info for this session
            const device = await Device.findOne({ where: { sessionId } });
            if (device && chats.length > 0) {
              console.log(
                `[BAILEYS-STORE] Saving ${chats.length} chats to database`
              );

              // Save to Chat table
              await this.saveChatsToBaileysTable(device, chats, "chats_upsert");

              console.log(
                `[BAILEYS-STORE] Successfully saved chats from upsert event`
              );

              // Keep minimal reference in memory for quick lookups
              chats.forEach((chat) => {
                store.chats.set(chat.id, {
                  id: chat.id,
                  name: chat.name || "Unknown",
                  lastUpdated: new Date(),
                });
              });
            }
          } catch (error) {
            console.error(
              `[BAILEYS-STORE] Error saving chats upsert to database:`,
              error
            );
            // Fallback to memory storage if database save fails
            chats.forEach((chat) => {
              store.chats.set(chat.id, {
                ...store.chats.get(chat.id),
                ...chat,
                lastUpdated: new Date(),
              });
            });
          }
        });

        // Listen for chats updates (real-time updates)
        ev.on("chats.update", async (chats) => {
          console.log(
            `[CHAT-TABLE] Received ${chats.length} chats update - saving to database`
          );

          try {
            // Get device info for this session
            const device = await Device.findOne({ where: { sessionId } });
            if (device && chats.length > 0) {
              console.log(
                `[CHAT-TABLE] Saving ${chats.length} chats to database`
              );

              // Save to Chat table
              await this.saveChatsToBaileysTable(device, chats, "chats_upsert");

              console.log(
                `[CHAT-TABLE] Successfully saved chats from update event`
              );

              // Keep minimal reference in memory for quick lookups
              chats.forEach((chat) => {
                store.chats.set(chat.id, {
                  id: chat.id,
                  name: chat.name || "Unknown",
                  lastUpdated: new Date(),
                });
              });
            }
          } catch (error) {
            console.error(
              `[CHAT-TABLE] Error saving chats update to database:`,
              error
            );
            // Fallback to memory storage if database save fails
            chats.forEach((chat) => {
              store.chats.set(chat.id, {
                ...store.chats.get(chat.id),
                ...chat,
                lastUpdated: new Date(),
              });
            });
          }
        });

        // Listen for chats set (initial load) and save to database
        ev.on("chats.set", async ({ chats }) => {
          console.log(
            `[BAILEYS-STORE] Received ${chats.length} chats set - saving to database`
          );

          try {
            // Get device info for this session
            const device = await Device.findOne({ where: { sessionId } });
            if (device && chats.length > 0) {
              console.log(
                `[BAILEYS-STORE] Saving ${chats.length} chats to database`
              );

              // Save to Chat table
              await this.saveChatsToBaileysTable(device, chats, "chats_set");

              console.log(
                `[BAILEYS-STORE] Successfully saved chats from set event`
              );

              // Keep minimal reference in memory for quick lookups
              chats.forEach((chat) => {
                store.chats.set(chat.id, {
                  id: chat.id,
                  name: chat.name || "Unknown",
                  lastUpdated: new Date(),
                });
              });
            }
          } catch (error) {
            console.error(
              `[BAILEYS-STORE] Error saving chats set to database:`,
              error
            );
            // Fallback to memory storage if database save fails
            chats.forEach((chat) => {
              store.chats.set(chat.id, {
                ...chat,
                lastUpdated: new Date(),
              });
            });
          }
        });

        // Listen for messages upsert
        ev.on("messages.upsert", ({ messages, type }) => {
          console.log(
            `[BAILEYS-STORE] Received ${messages.length} messages (${type})`
          );
          messages.forEach((message) => {
            const key = `${message.key.remoteJid}_${message.key.id}`;
            store.messages.set(key, {
              ...message,
              lastUpdated: new Date(),
            });
          });
        });
      },

      // Store methods for compatibility
      all: () => Array.from(store.chats.values()),

      // Load messages method
      loadMessages: (jid, count = 25, cursor = null) => {
        const messages = Array.from(store.messages.values())
          .filter((msg) => msg.key.remoteJid === jid)
          .sort((a, b) => (b.messageTimestamp || 0) - (a.messageTimestamp || 0))
          .slice(0, count);
        return messages;
      },

      // Get contacts count
      getContactsCount: () => Object.keys(store.contacts).length,

      // Get chats count
      getChatsCount: () => store.chats.size,

      // Get messages count
      getMessagesCount: () => store.messages.size,
    };

    this.stores.set(sessionId, store);
    return store;
  }

  /**
   * Get contacts from Baileys data store (now database-backed)
   */
  async fetchContactsFromBaileysStore(deviceId) {
    try {
      console.log(
        `[BAILEYS-STORE] Fetching contacts for device ${deviceId} from database`
      );

      // Get device to find session
      const device = await Device.findOne({ where: { id: deviceId } });
      if (!device) {
        throw new Error(`Device with ID ${deviceId} not found`);
      }

      // Fetch contacts from new Contact table (Baileys events only)
      const contacts = await Contact.findAll({
        where: {
          sessionId: device.sessionId,
        },
        order: [["updatedAt", "DESC"]],
      });

      console.log(
        `[BAILEYS-STORE] Found ${contacts.length} contacts in database`
      );

      // Format contacts for API response
      const formattedContacts = contacts.map((contact) => ({
        jid: contact.jid,
        phoneNumber: contact.phoneNumber,
        whatsappName: contact.name || contact.notify || "Unknown",
        contactName: contact.name || null, // Real contact name
        status: contact.status || "",
        pictureUrl: contact.pictureUrl || null,
        type: "individual", // Contact table only stores individual contacts
        source: "baileys_contact_table",
        sourceDetail: `Real contacts from Baileys events (${contact.source})`,
        lastSeen: contact.lastSeen,
        isContact: contact.isContact,
        verifiedName: contact.verifiedName,
        businessProfile: contact.businessProfile,
        lastUpdated: contact.updatedAt,
        dataSource: contact.source, // Original source (contacts_upsert, contacts_set, etc.)
      }));

      return {
        success: true,
        source: "baileys_store_database",
        message: `Successfully fetched ${contacts.length} contacts from Baileys store (database)`,
        contacts: formattedContacts,
        count: contacts.length,
      };
    } catch (error) {
      console.error(`[BAILEYS-STORE] Error fetching contacts:`, error);
      throw error;
    }
  }

  /**
   * Get chats from Baileys data store
   */
  async fetchChatsFromBaileysStore(deviceId) {
    try {
      console.log(`[BAILEYS-STORE] Fetching chats for device ${deviceId}`);

      // Get device to find session
      const device = await Device.findOne({ where: { id: deviceId } });
      if (!device) {
        throw new Error(`Device with ID ${deviceId} not found`);
      }

      const sessionId = device.sessionId;
      const store = this.stores.get(sessionId);

      if (!store) {
        throw new Error(`No Baileys store found for session ${sessionId}`);
      }

      // Get chats from the store
      const chats = store.chats.all();

      console.log(`[BAILEYS-STORE] Found ${chats.length} chats in store`);

      // Format chats for API response
      const formattedChats = chats.map((chat) => ({
        jid: chat.id,
        name: chat.name || chat.notify || "Unknown",
        type: chat.id.includes("@g.us") ? "group" : "individual",
        unreadCount: chat.unreadCount || 0,
        lastMessageTime: chat.conversationTimestamp
          ? new Date(chat.conversationTimestamp * 1000)
          : null,
        archived: chat.archived || false,
        pinned: chat.pinned || false,
        muted: chat.mute || false,
        source: "baileys_store",
      }));

      return {
        success: true,
        source: "baileys_store",
        message: `Successfully fetched ${chats.length} chats from Baileys store`,
        chats: formattedChats,
        count: chats.length,
      };
    } catch (error) {
      console.error(`[BAILEYS-STORE] Error fetching chats:`, error);
      throw error;
    }
  }

  /**
   * Save contacts to the new Contact table (from Baileys events)
   */
  async saveContactsToBaileysTable(device, contacts, source) {
    try {
      console.log(
        `[CONTACT-TABLE] Saving ${contacts.length} contacts from ${source}`
      );

      const savedContacts = [];
      for (const contact of contacts) {
        try {
          // Create standardized contact data for the Contact table
          const contactData = {
            userId: device.userId,
            sessionId: device.sessionId,
            jid: contact.id,
            phoneNumber: contact.id.split("@")[0],
            name: contact.name || null,
            notify: contact.notify || null,
            verifiedName: contact.verifiedName || null,
            status: contact.status || null,
            pictureUrl: contact.imgUrl || null,
            isContact: contact.isContact || false,
            isBlocked: contact.isBlocked || false,
            source: source,
            lastSeen: contact.lastKnownPresence?.lastSeen
              ? new Date(contact.lastKnownPresence.lastSeen)
              : null,
            businessProfile: contact.businessProfile || null,
          };

          // Use upsert to avoid duplicates
          const [savedContact, created] = await Contact.upsert(contactData, {
            where: { sessionId: device.sessionId, jid: contact.id },
          });

          savedContacts.push(savedContact);

          if (created) {
            console.log(`[CONTACT-TABLE] Created new contact: ${contact.id}`);
          } else {
            console.log(
              `[CONTACT-TABLE] Updated existing contact: ${contact.id}`
            );
          }
        } catch (contactError) {
          console.error(
            `[CONTACT-TABLE] Error saving contact ${contact.id}:`,
            contactError
          );
        }
      }

      console.log(
        `[CONTACT-TABLE] Successfully processed ${savedContacts.length}/${contacts.length} contacts`
      );
      return savedContacts;
    } catch (error) {
      console.error(`[CONTACT-TABLE] Error saving contacts:`, error);
      throw error;
    }
  }

  /**
   * Save chats to the new Chat table (from Baileys events)
   */
  async saveChatsToBaileysTable(device, chats, source) {
    try {
      console.log(`[CHAT-TABLE] Saving ${chats.length} chats from ${source}`);

      const savedChats = [];
      for (const chat of chats) {
        try {
          // Determine chat type
          let chatType = "individual";
          if (chat.id.includes("@g.us")) {
            chatType = "group";
          } else if (chat.id.includes("@broadcast")) {
            chatType = "broadcast";
          }

          // Create standardized chat data for the Chat table
          const chatData = {
            userId: device.userId,
            sessionId: device.sessionId,
            jid: chat.id,
            name: chat.name || chat.subject || null,
            type: chatType,
            conversationTimestamp: chat.conversationTimestamp
              ? new Date(chat.conversationTimestamp * 1000)
              : null,
            unreadCount: chat.unreadCount || 0,
            archived: chat.archived || false,
            pinned: chat.pinned || false,
            muted: chat.mute > 0 ? new Date(chat.mute * 1000) : null,
            readOnly: chat.readOnly || false,
            ephemeralExpiration: chat.ephemeralExpiration || null,
            lastMessageTimestamp: chat.lastMessageRecvTimestamp
              ? new Date(chat.lastMessageRecvTimestamp)
              : null,
            source: source,
            metadata: {
              participantCount: chat.size || null,
              description: chat.desc || null,
              owner: chat.owner || null,
              creation: chat.creation || null,
            },
          };

          // Use upsert to avoid duplicates
          const [savedChat, created] = await Chat.upsert(chatData, {
            where: { sessionId: device.sessionId, jid: chat.id },
          });

          savedChats.push(savedChat);

          if (created) {
            console.log(
              `[CHAT-TABLE] Created new chat: ${chat.id} (${chatType})`
            );
          } else {
            console.log(
              `[CHAT-TABLE] Updated existing chat: ${chat.id} (${chatType})`
            );
          }
        } catch (chatError) {
          console.error(
            `[CHAT-TABLE] Error saving chat ${chat.id}:`,
            chatError
          );
        }
      }

      console.log(
        `[CHAT-TABLE] Successfully processed ${savedChats.length}/${chats.length} chats`
      );
      return savedChats;
    } catch (error) {
      console.error(`[CHAT-TABLE] Error saving chats:`, error);
      throw error;
    }
  }

  /**
   * Get chats from new Chat table
   */
  async fetchChatsFromBaileysTable(deviceId) {
    try {
      console.log(
        `[CHAT-TABLE] Fetching chats for device ${deviceId} from database`
      );

      // Get device to find session
      const device = await Device.findOne({ where: { id: deviceId } });
      if (!device) {
        throw new Error(`Device with ID ${deviceId} not found`);
      }

      // Fetch chats from new Chat table
      const chats = await Chat.findAll({
        where: {
          sessionId: device.sessionId,
        },
        order: [["conversationTimestamp", "DESC"]],
      });

      console.log(`[CHAT-TABLE] Found ${chats.length} chats in database`);

      // Format chats for API response
      const formattedChats = chats.map((chat) => ({
        jid: chat.jid,
        name: chat.name || "Unknown",
        type: chat.type,
        conversationTimestamp: chat.conversationTimestamp,
        unreadCount: chat.unreadCount,
        archived: chat.archived,
        pinned: chat.pinned,
        muted: chat.muted,
        readOnly: chat.readOnly,
        ephemeralExpiration: chat.ephemeralExpiration,
        lastMessageTimestamp: chat.lastMessageTimestamp,
        source: "baileys_chat_table",
        sourceDetail: `Chats from Baileys events (${chat.source})`,
        lastUpdated: chat.updatedAt,
        dataSource: chat.source,
        metadata: chat.metadata,
      }));

      return {
        success: true,
        source: "baileys_chat_table",
        message: `Successfully fetched ${chats.length} chats from Baileys Chat table`,
        chats: formattedChats,
        count: chats.length,
      };
    } catch (error) {
      console.error(`[CHAT-TABLE] Error fetching chats:`, error);
      throw error;
    }
  }

  /**
   * Determine if AI should be used for this chat
   * Device settings override chat settings (device has final say)
   */
  shouldUseAI(chatSettings, device) {
    // Device setting overrides everything - if device disables AI, no chat can enable it
    if (device.aiEnabled === false) {
      return false;
    }

    // If device allows AI (true or null), then use chat setting
    return chatSettings.aiEnabled;
  }

  /**
   * Determine if auto-reply should be used for this chat
   * Device settings override chat settings (device has final say)
   */
  shouldUseAutoReply(chatSettings, device) {
    // Device setting overrides everything - if device disables AI, no chat can enable it
    if (device.aiEnabled === false) {
      return false;
    }

    // If device allows AI (true or null), then use chat setting
    return chatSettings.aiEnabled;
  }

  /**
   * Start periodic memory cleanup to remove expired conversation memories
   */
  startMemoryCleanup() {
    const config = require("../config/config");
    const cleanupInterval = config.ai.memoryCleanupInterval * 1000; // Convert to milliseconds

    setInterval(async () => {
      try {
        await this.aiService.cleanupExpiredMemories();
        console.log("✅ Conversation memory cleanup completed");
      } catch (error) {
        console.error("❌ Error during memory cleanup:", error);
      }
    }, cleanupInterval);

    console.log(
      `🧹 Memory cleanup scheduled every ${config.ai.memoryCleanupInterval} seconds`
    );
  }
}

// Create singleton instance
const whatsAppService = new WhatsAppService();
module.exports = whatsAppService;
