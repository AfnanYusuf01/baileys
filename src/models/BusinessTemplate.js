const { DataTypes } = require("sequelize");

module.exports = (sequelize) => {
  const BusinessTemplate = sequelize.define(
    "BusinessTemplate",
    {
      id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true,
      },
      businessType: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: "Type of business (ecommerce, restaurant, healthcare, etc.)",
      },
      language: {
        type: DataTypes.STRING(2),
        allowNull: false,
        defaultValue: "id",
        comment: "Language code (id, en, ms)",
      },
      botName: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: "Name of the AI assistant",
      },
      prompt: {
        type: DataTypes.TEXT,
        allowNull: false,
        comment: "AI system prompt template",
      },
      productKnowledge: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: "Product knowledge base template",
      },
      salesScripts: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: "Sales scripts and responses template",
      },
      businessRules: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: "Business rules and guidelines",
      },
      triggers: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: "Comma-separated trigger words",
      },
      // Advanced features
      customerSegmentation: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "Customer segmentation rules and responses",
      },
      upsellStrategies: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "Upselling and cross-selling strategies",
      },
      objectionHandling: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "Common objections and responses",
      },
      faqResponses: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "Frequently asked questions and answers",
      },
      seasonalPromotions: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "Seasonal campaigns and promotions",
      },
      escalationRules: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "When and how to escalate to human agents",
      },
      isActive: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        comment: "Whether this template is active",
      },
      version: {
        type: DataTypes.STRING,
        defaultValue: "1.0",
        comment: "Template version for updates",
      },
    },
    {
      timestamps: true,
      indexes: [
        {
          unique: true,
          fields: ["businessType", "language"],
          name: "unique_business_language",
        },
        {
          fields: ["businessType"],
        },
        {
          fields: ["language"],
        },
        {
          fields: ["isActive"],
        },
      ],
    }
  );

  return BusinessTemplate;
};
