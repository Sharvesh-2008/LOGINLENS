'use strict';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'file:./test.db';
process.env.JWT_SECRET = 'loginlens-test-secret-not-for-production';
process.env.JWT_EXPIRES_IN = '1h';
process.env.RATE_LIMIT_MAX = '100000';
process.env.AUTH_RATE_LIMIT_MAX = '100000';
process.env.ML_ENABLED = 'false';
process.env.PORT = '0';
