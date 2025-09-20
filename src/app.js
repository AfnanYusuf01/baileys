const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const { sequelize } = require("./models");
const config = require("./config/config");
const path = require("path");

// Import routes
const whatsappRoutes = require("./routes/index");
const businessTemplateRoutes = require("./routes/businessTemplateRoutes");
const warmerRoutes = require("./routes/warmerRoutes");

// Import WhatsApp service (it's exported as a singleton instance)
const whatsappService = require("./services/WhatsAppService");

// Import Warmer service
const warmerService = require("./services/WarmerService");

// Import cron jobs
require("./jobs/cleanupMemories");
require("./jobs/cleanupExpiredFiles");

// Process error handlers to prevent crashes
process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  // Log the error but don't exit the process
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
  // Log the error but don't exit the process
});

// Create Express app
const app = express();

// Middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net"],
        styleSrc: ["'self'", "'unsafe-inline'", "cdn.jsdelivr.net"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'", "ws:", "wss:"],
        upgradeInsecureRequests: [],
      },
    },
    crossOriginEmbedderPolicy: false,
  })
);
app.use(cors());
app.use(express.json());

// Serve static files from public directory
app.use(express.static(path.join(__dirname, "../public")));

// Rate limiting
const limiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
});
app.use(limiter);

// Routes
app.use("/api/whatsapp", whatsappRoutes);
app.use("/api/business-templates", businessTemplateRoutes);
app.use("/api/warmer", warmerRoutes);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: "Something went wrong!" });
});

// Initialize database and start server
async function startServer() {
  try {
    // Connect to database using Sequelize
    await sequelize.authenticate();
    console.log(
      `Connected to ${config.database.url ? "PostgreSQL" : "MySQL"} database`
    );

    // Sync models with database (this will create/update tables and indexes)
    await sequelize.sync({
      force: false, // Never force drop tables - preserve data
      alter: false, // Disable altering to avoid PostgreSQL type conversion issues
    });
    console.log("Database models synchronized successfully");

    // Initialize WhatsApp service
    console.log("Initializing WhatsApp service...");
    await whatsappService.init();
    console.log("WhatsApp service initialized");

    // Initialize Warmer service
    console.log("Initializing Warmer service...");
    await warmerService.init();
    console.log("Warmer service initialized");

    // Start server
    const PORT = config.port;
    app.listen(PORT, () => {
      console.log(`REST API server is running on port ${PORT}`);
      console.log(`WebSocket server is running on port ${config.wsPort}`);
    });
  } catch (err) {
    console.error("Failed to start server:", err);
    if (err.name === "SequelizeUniqueConstraintError") {
      console.error(
        "Duplicate key error. This might be because the database was already initialized."
      );
    }
    process.exit(1);
  }
}

startServer();
