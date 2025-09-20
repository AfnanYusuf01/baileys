const { DataTypes } = require("sequelize");

module.exports = (sequelize) => {
  const AuthData = sequelize.define(
    "AuthData",
    {
      session_id: {
        type: DataTypes.STRING,
        primaryKey: true,
        allowNull: false,
      },
      auth_data: {
        type: DataTypes.TEXT,
        allowNull: true,
      },
    },
    {
      tableName: "auth_data",
      timestamps: true,
      createdAt: "created_at",
      updatedAt: "updated_at",
    }
  );

  return AuthData;
};
