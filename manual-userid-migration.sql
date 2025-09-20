-- Manual userId Migration to UUID Format
-- Run this SQL script directly in your PostgreSQL database

-- Step 1: Add temporary columns
ALTER TABLE "Devices" ADD COLUMN "userId_temp" VARCHAR;
ALTER TABLE "Messages" ADD COLUMN "userId_temp" VARCHAR;
ALTER TABLE "contact_data" ADD COLUMN "userId_temp" VARCHAR;
ALTER TABLE "UserAISettings" ADD COLUMN "userId_temp" VARCHAR;

-- Step 2: Convert existing data
UPDATE "Devices" SET "userId_temp" = CAST("userId" AS VARCHAR);
UPDATE "Messages" SET "userId_temp" = CAST("userId" AS VARCHAR);
UPDATE "contact_data" SET "userId_temp" = CAST("userId" AS VARCHAR);
UPDATE "UserAISettings" SET "userId_temp" = CAST("userId" AS VARCHAR);

-- Step 3: Drop old columns
ALTER TABLE "Devices" DROP COLUMN "userId";
ALTER TABLE "Messages" DROP COLUMN "userId";
ALTER TABLE "contact_data" DROP COLUMN "userId";
ALTER TABLE "UserAISettings" DROP COLUMN "userId";

-- Step 4: Rename temp columns
ALTER TABLE "Devices" RENAME COLUMN "userId_temp" TO "userId";
ALTER TABLE "Messages" RENAME COLUMN "userId_temp" TO "userId";
ALTER TABLE "contact_data" RENAME COLUMN "userId_temp" TO "userId";
ALTER TABLE "UserAISettings" RENAME COLUMN "userId_temp" TO "userId";

-- Step 5: Add constraints
ALTER TABLE "Devices" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Messages" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "contact_data" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "UserAISettings" ALTER COLUMN "userId" SET NOT NULL;

-- Step 6: Add UNIQUE constraint separately
ALTER TABLE "UserAISettings" ADD CONSTRAINT "UserAISettings_userId_unique" UNIQUE ("userId");

-- Add comments
COMMENT ON COLUMN "Devices"."userId" IS 'User ID (UUID format) who owns this device';
COMMENT ON COLUMN "Messages"."userId" IS 'User ID (UUID format) who sent this message';
COMMENT ON COLUMN "contact_data"."userId" IS 'User ID (UUID format) who owns this contact';
COMMENT ON COLUMN "UserAISettings"."userId" IS 'User ID (UUID format) for AI settings'; 