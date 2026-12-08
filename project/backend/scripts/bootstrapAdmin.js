const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectDB = require('../config/db');
const User = require('../models/User');
const { ROLES } = require('../config/constants');
const { validatePasswordStrength } = require('../utils/passwordPolicy');

const readHidden = (prompt) =>
  new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== 'function') {
      reject(new Error('Run this command in an interactive terminal to enter the password securely.'));
      return;
    }

    process.stdout.write(prompt);
    input.setEncoding('utf8');
    input.setRawMode(true);
    input.resume();

    let value = '';
    const onData = (chunk) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Password entry cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(value);
          return;
        }
        if (character === '\u0008' || character === '\u007f') {
          value = value.slice(0, -1);
        } else {
          value += character;
        }
      }
    };
    const cleanup = () => {
      input.removeListener('data', onData);
      input.setRawMode(false);
      input.pause();
    };

    input.on('data', onData);
  });

const bootstrapAdmin = async () => {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error('Usage: npm run bootstrap:admin -- <email>');
  }
  if (!process.env.MONGODB_URI && !process.env.MONGO_URI) {
    throw new Error('Set MONGODB_URI (or MONGO_URI) for the intended database before running this command.');
  }

  const password = await readHidden('New admin password: ');
  const passwordCheck = validatePasswordStrength(password);
  if (!passwordCheck.valid) {
    throw new Error(passwordCheck.errors.join('. '));
  }

  const confirmation = await readHidden('Confirm admin password: ');
  if (password !== confirmation) {
    throw new Error('Passwords do not match.');
  }

  await connectDB();
  const existingUser = await User.findOne({ email }).select('_id');
  if (existingUser) {
    throw new Error(`An account already exists for ${email}; no changes were made.`);
  }

  await User.create({
    name: 'Platform Administrator',
    email,
    password,
    role: ROLES.ADMIN,
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  console.log(`Admin account created for ${email}.`);
};

if (require.main === module) {
  bootstrapAdmin()
    .catch((error) => {
      console.error(`Admin bootstrap failed: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(async () => {
      if (mongoose.connection.readyState !== 0) {
        await mongoose.disconnect();
      }
    });
}
