
const mongoose = require('mongoose');

/**
 * Establishes connection to MongoDB using Mongoose.
 * @returns {Promise<mongoose.Connection>}
 */
const connectDB = async () => {
  try {
    // Read MongoDB URI from environment variables
    // Accept both MONGODB_URI (used in .env.example) and MONGO_URI (legacy name)
    const mongoUri =
      process.env.MONGODB_URI ||
      process.env.MONGO_URI ||
      'mongodb://127.0.0.1:27017/abha_health_platform';

    // Connect to MongoDB (local or Atlas); fail fast with a clear message if unreachable
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 8000,
    });

    console.log(
      `MongoDB Connected: ${conn.connection.host} (DB: ${conn.connection.name})`
    );

    mongoose.connection.on('error', (err) => {
      console.error(`MongoDB runtime error: ${err.message}`);
    });

    mongoose.connection.on('disconnected', () => {
      console.warn('MongoDB disconnected');
    });

    return conn.connection;

  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    console.error(
      'Tip: make sure MongoDB is running (mongod) or put a valid MONGODB_URI in backend/.env'
    );
    process.exit(1);
  }
};

module.exports = connectDB;


