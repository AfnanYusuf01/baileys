require("dotenv").config();

// Create configuration that supports both Supabase (PostgreSQL) and MySQL
const createDatabaseConfig = (env = "development") => {
  if (process.env.DATABASE_URL) {
    // Supabase/PostgreSQL configuration
    return {
      use_env_variable: "DATABASE_URL",
      dialect: "postgres",
      dialectOptions: {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      },
      timezone: "Asia/Jakarta",
    };
  } else {
    // Fallback MySQL configuration for local development
    const testSuffix = env === "test" ? "_test" : "";
    return {
      username: process.env.DB_USER || "root",
      password: process.env.DB_PASSWORD || "",
      database: process.env.DB_NAME + testSuffix || `waserver${testSuffix}`,
      host: process.env.DB_HOST || "localhost",
      port: process.env.DB_PORT || 3306,
      dialect: "mysql",
      timezone: "Asia/Jakarta",
      dialectOptions: {
        charset: "utf8mb4",
        collate: "utf8mb4_unicode_ci",
        timezone: "Asia/Jakarta",
      },
    };
  }
};

module.exports = {
  development: createDatabaseConfig("development"),
  test: createDatabaseConfig("test"),
  production: createDatabaseConfig("production"),
};
