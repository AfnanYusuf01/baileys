const { DataTypes } = require("sequelize");

module.exports = (sequelize) => {
  const Contact = sequelize.define(
    "Contact",
    {
      id: {
        type: DataTypes.BIGINT,
        primaryKey: true,
        autoIncrement: true,
      },
      userId: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: "User ID who owns this contact",
      },
      sessionId: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: "WhatsApp session ID",
      },
      jid: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: "WhatsApp JID (e.g., 1234567890@s.whatsapp.net)",
      },
      phoneNumber: {
        type: DataTypes.STRING,
        allowNull: false,
        comment: "Phone number without country code symbols",
      },
      name: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: "Contact display name",
      },
      notify: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: "WhatsApp notify name",
      },
      verifiedName: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: "WhatsApp verified business name",
      },
      status: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: "WhatsApp status message",
      },
      pictureUrl: {
        type: DataTypes.STRING,
        allowNull: true,
        comment: "Profile picture URL",
      },
      isContact: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        comment: "Whether this is a real contact or just a chat participant",
      },
      isBlocked: {
        type: DataTypes.BOOLEAN,
        defaultValue: false,
        comment: "Whether this contact is blocked",
      },
      source: {
        type: DataTypes.ENUM("contacts_upsert", "contacts_set"),
        allowNull: false,
        comment: "Source of contact data (which Baileys event)",
      },
      lastSeen: {
        type: DataTypes.DATE,
        allowNull: true,
        comment: "Last seen timestamp",
      },
      businessProfile: {
        type: DataTypes.JSON,
        allowNull: true,
        comment: "Business profile data if applicable",
      },
    },
    {
      indexes: [
        {
          unique: true,
          fields: ["sessionId", "jid"],
          name: "unique_session_jid_contact",
        },
        {
          fields: ["userId"],
        },
        {
          fields: ["phoneNumber"],
        },
        {
          fields: ["source"],
        },
        {
          fields: ["isContact"],
        },
      ],
      timestamps: true,
    }
  );

  return Contact;
};
