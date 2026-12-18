process.loadEnvFile?.(".env");
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.AI_API_KEY = "";
process.env.STORAGE_DIR = "storage-test";
