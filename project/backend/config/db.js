
const mongoose = require('mongoose');

/**
 * Establishes connection to MongoDB using Mongoose.
 * @returns {Promise<mongoose.Connection>}
 */
const connectDB = async () => {
  try {
    // Read MongoDB URI from environment variables
    const mongoUri = process.env.MONGO_URI;

    if (!mongoUri) {
      throw new Error('MONGO_URI is not defined in environment variables');
    }

    // Connect to MongoDB Atlas
    const conn = await mongoose.connect(mongoUri);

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
    process.exit(1);
  }
};

module.exports = connectDB;


