"use strict";

module.exports = {
  up: async (queryInterface, Sequelize) => {
    await queryInterface.createTable("Devices", {
      id: {
        type: Sequelize.BIGINT,
        primaryKey: true,
        autoIncrement: true,
      },
      name: {
        type: Sequelize.STRING,
        allowNull: false,
        comment: "Name of the device/instance",
      },
      sessionId: {
        type: Sequelize.STRING,
        unique: true,
        allowNull: false,
        comment: "WhatsApp session identifier",
      },
      status: {
        type: Sequelize.ENUM("disconnected", "connecting", "connected"),
        defaultValue: "disconnected",
        allowNull: false,
      },
      qrCode: {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: "Latest QR code for connection",
      },
      lastSeen: {
        type: Sequelize.DATE,
        allowNull: true,
        comment: "Last connection timestamp",
      },
      createdAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP"),
      },
      updatedAt: {
        type: Sequelize.DATE,
        allowNull: false,
        defaultValue: Sequelize.literal("CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"),
      },
    });

    // Add indexes
    await queryInterface.addIndex("Devices", ["sessionId"]);
    await queryInterface.addIndex("Devices", ["status"]);
  },

  down: async (queryInterface, Sequelize) => {
    await queryInterface.dropTable("Devices");
  },
};