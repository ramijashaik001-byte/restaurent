import { FastifyInstance } from 'fastify';
import { authRoutes } from './auth';
import { userRoutes } from './users';
import { patientRoutes } from './patients';
import { doctorRoutes } from './doctors';
import { appointmentRoutes } from './appointments';
import { admissionRoutes } from './admissions';
import { prescriptionRoutes } from './prescriptions';
import { pharmacyRoutes } from './pharmacy';
import { labRoutes } from './laboratory';
import { imagingRoutes } from './imaging';
import { billingRoutes } from './billing';
import { insuranceRoutes } from './insurance';
import { inventoryRoutes } from './inventory';
import { notificationRoutes } from './notifications';
import { reportRoutes } from './reports';
import { wardRoutes } from './wards';
import { healthRoutes } from './health';

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  await app.register(healthRoutes, { prefix: '/' });
  await app.register(authRoutes, { prefix: '/auth' });
  await app.register(userRoutes, { prefix: '/users' });
  await app.register(patientRoutes, { prefix: '/patients' });
  await app.register(doctorRoutes, { prefix: '/doctors' });
  await app.register(appointmentRoutes, { prefix: '/appointments' });
  await app.register(admissionRoutes, { prefix: '/admissions' });
  await app.register(prescriptionRoutes, { prefix: '/prescriptions' });
  await app.register(pharmacyRoutes, { prefix: '/pharmacy' });
  await app.register(labRoutes, { prefix: '/laboratory' });
  await app.register(imagingRoutes, { prefix: '/imaging' });
  await app.register(billingRoutes, { prefix: '/billing' });
  await app.register(insuranceRoutes, { prefix: '/insurance' });
  await app.register(inventoryRoutes, { prefix: '/inventory' });
  await app.register(notificationRoutes, { prefix: '/notifications' });
  await app.register(reportRoutes, { prefix: '/reports' });
  await app.register(wardRoutes, { prefix: '/wards' });
}