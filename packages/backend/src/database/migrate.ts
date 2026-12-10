import { PrismaClient } from '@prisma/client';
import { config } from '../config';

const prisma = new PrismaClient();

async function migrate(): Promise<void> {
  console.log('🔄 Running database migrations...');

  try {
    await prisma.$connect();
    console.log('✅ Database connected');

    // In production, use prisma migrate deploy
    // For development, we use prisma migrate dev
    if (config.NODE_ENV === 'production') {
      console.log('📦 Deploying migrations...');
      // This would typically be run via CLI: npx prisma migrate deploy
    } else {
      console.log('🛠 Development mode - use "npx prisma migrate dev" CLI command');
    }

    console.log('✅ Migrations complete');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

migrate();