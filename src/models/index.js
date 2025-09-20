const { Sequelize } = require("sequelize");
const config = require("../config/config");

// Create Sequelize instance - handle both URL and parameter-based configuration
const sequelize = config.database.url
  ? new Sequelize(config.database.url, {
      dialect: config.database.dialect,
      dialectOptions: config.database.dialectOptions,
      timezone: config.database.timezone,
      define: config.database.define,
      logging: false, // Set to console.log to see SQL queries
    })
  : new Sequelize({
      ...config.database,
      timezone: "Asia/Jakarta", // Set timezone for Sequelize
      dialectOptions: {
        ...config.database.dialectOptions,
        timezone: "Asia/Jakarta", // Set timezone for MySQL connections
      },
      logging: false, // Set to console.log to see SQL queries
    });

// Import models
const Device = require("./Device")(sequelize);
const Message = require("./Message")(sequelize);
const ContactData = require("./ContactData")(sequelize);
const Contact = require("./Contact")(sequelize);
const Chat = require("./Chat")(sequelize);
const ChatSettings = require("./ChatSettings")(sequelize);
const AIConversationMemory = require("./AIConversationMemory")(sequelize);
const AIUsageLog = require("./AIUsageLog")(sequelize);
const AICostAlert = require("./AICostAlert")(sequelize);
const UserAISettings = require("./UserAISettings")(sequelize);
const BusinessTemplate = require("./BusinessTemplate")(sequelize);
const AIProvider = require("./AIProvider")(sequelize);
const AIModel = require("./AIModel")(sequelize);
const StoredFile = require("./StoredFile")(sequelize);
const AuthData = require("./AuthData")(sequelize);

// Warmer models
const WarmerCampaign = require("./WarmerCampaign")(sequelize);
const WarmerConversationTemplate = require("./WarmerConversationTemplate")(
  sequelize
);
const WarmerConversationLog = require("./WarmerConversationLog")(sequelize);

// Define associations
Device.hasMany(Message, { foreignKey: "sessionId", sourceKey: "sessionId" });
Message.belongsTo(Device, { foreignKey: "sessionId", targetKey: "sessionId" });

Device.hasMany(ChatSettings, { foreignKey: "deviceId" });
ChatSettings.belongsTo(Device, { foreignKey: "deviceId" });

// AI Provider associations
AIProvider.hasMany(AIModel, { foreignKey: "providerId", as: "models" });
AIModel.belongsTo(AIProvider, { foreignKey: "providerId", as: "provider" });

// StoredFile associations
Device.hasMany(StoredFile, { foreignKey: "deviceId", as: "storedFiles" });
StoredFile.belongsTo(Device, { foreignKey: "deviceId", as: "device" });

// Call associate methods for warmer models
if (WarmerCampaign.associate) {
  WarmerCampaign.associate({
    WarmerConversationTemplate,
    WarmerConversationLog,
  });
}
if (WarmerConversationTemplate.associate) {
  WarmerConversationTemplate.associate({
    WarmerCampaign,
  });
}
if (WarmerConversationLog.associate) {
  WarmerConversationLog.associate({
    WarmerCampaign,
    WarmerConversationTemplate,
  });
}

module.exports = {
  sequelize,
  Device,
  Message,
  ContactData,
  Contact,
  Chat,
  ChatSettings,
  AIConversationMemory,
  AIUsageLog,
  AICostAlert,
  UserAISettings,
  BusinessTemplate,
  AIProvider,
  AIModel,
  WarmerCampaign,
  WarmerConversationTemplate,
  WarmerConversationLog,
  StoredFile,
  AuthData,
};
