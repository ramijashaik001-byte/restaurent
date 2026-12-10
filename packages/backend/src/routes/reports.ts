import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { prisma } from '../database/prisma';
import { UserRole, AppointmentStatus, BillingStatus, PatientStatus, LabTestStatus, ImagingStatus } from '@prisma/client';
import { requirePermission, AuthenticatedRequest } from '../middleware/auth';
import { logger } from '../utils/logger';

const reportQuerySchema = z.object({
  query: z.object({
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    doctorId: z.string().uuid().optional(),
    department: z.string().optional(),
    groupBy: z.enum(['day', 'week', 'month']).optional(),
  }),
});

const exportQuerySchema = z.object({
  query: z.object({
    startDate: z.string().datetime().optional(),
    endDate: z.string().datetime().optional(),
    format: z.enum(['json', 'csv']).default('json'),
    doctorId: z.string().uuid().optional(),
    department: z.string().optional(),
  }),
});

export async function reportRoutes(app: FastifyInstance): Promise<void> {
  app.get('/dashboard', {
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const startOfWeek = new Date(today.setDate(today.getDate() - today.getDay()));
    const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
    const startOfYear = new Date(today.getFullYear(), 0, 1);

    const [
      totalPatients,
      newPatientsToday,
      newPatientsWeek,
      newPatientsMonth,
      totalDoctors,
      activeDoctors,
      totalAppointmentsToday,
      totalAppointmentsWeek,
      totalAppointmentsMonth,
      appointmentsByStatus,
      appointmentsByType,
      currentInpatients,
      admissionsToday,
      dischargesToday,
      totalRevenue,
      revenueToday,
      revenueWeek,
      revenueMonth,
      pendingBills,
      overdueBills,
      lowStockItems,
      expiringItems,
      totalInventoryValue,
    ] = await Promise.all([
      prisma.patient.count({ where: { deletedAt: null } }),
      prisma.patient.count({ where: { deletedAt: null, createdAt: { gte: startOfDay } } }),
      prisma.patient.count({ where: { deletedAt: null, createdAt: { gte: startOfWeek } } }),
      prisma.patient.count({ where: { deletedAt: null, createdAt: { gte: startOfMonth } } }),
      prisma.doctor.count(),
      prisma.doctor.count({ where: { isAvailable: true } }),
      prisma.appointment.count({ where: { scheduledAt: { gte: startOfDay, lt: new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000) } } }),
      prisma.appointment.count({ where: { scheduledAt: { gte: startOfWeek } } }),
      prisma.appointment.count({ where: { scheduledAt: { gte: startOfMonth } } }),
      prisma.appointment.groupBy({ by: ['status'], _count: true }),
      prisma.appointment.groupBy({ by: ['type'], _count: true }),
      prisma.admission.count({ where: { status: PatientStatus.INPATIENT } }),
      prisma.admission.count({ where: { admittedAt: { gte: startOfDay } } }),
      prisma.admission.count({ where: { dischargedAt: { gte: startOfDay } } }),
      prisma.payment.aggregate({ _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { paidAt: { gte: startOfDay } }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { paidAt: { gte: startOfWeek } }, _sum: { amount: true } }),
      prisma.payment.aggregate({ where: { paidAt: { gte: startOfMonth } }, _sum: { amount: true } }),
      prisma.bill.count({ where: { status: { in: ['PENDING', 'PARTIAL'] } } }),
      prisma.bill.count({ where: { status: 'OVERDUE' } }),
      prisma.inventoryItem.count({ where: { isActive: true, quantity: { lte: prisma.inventoryItem.fields.minimumStock } } }),
      prisma.inventoryItem.count({ where: { isActive: true, expiryDate: { lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), gt: new Date() } } }),
      prisma.inventoryItem.aggregate({ where: { isActive: true }, _sum: { sellingPrice: true } }),
    ]);

    return reply.send({
      success: true,
      data: {
        patients: {
          total: totalPatients,
          newToday: newPatientsToday,
          newThisWeek: newPatientsWeek,
          newThisMonth: newPatientsMonth,
        },
        doctors: {
          total: totalDoctors,
          active: activeDoctors,
        },
        appointments: {
          today: totalAppointmentsToday,
          thisWeek: totalAppointmentsWeek,
          thisMonth: totalAppointmentsMonth,
          byStatus: appointmentsByStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
          byType: appointmentsByType.reduce((acc, t) => ({ ...acc, [t.type]: t._count }), {}),
        },
        admissions: {
          currentInpatients,
          today: admissionsToday,
          dischargesToday,
        },
        revenue: {
          total: totalRevenue._sum.amount || 0,
          today: revenueToday._sum.amount || 0,
          thisWeek: revenueWeek._sum.amount || 0,
          thisMonth: revenueMonth._sum.amount || 0,
        },
        billing: {
          pending: pendingBills,
          overdue: overdueBills,
        },
        inventory: {
          lowStock: lowStockItems,
          expiring: expiringItems,
          totalValue: totalInventoryValue._sum.sellingPrice || 0,
        },
      },
    });
  });

  app.get('/appointments', {
    schema: reportQuerySchema,
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { startDate, endDate, doctorId, department, groupBy } = request.query as any;

    const where: any = {};
    if (startDate || endDate) {
      where.scheduledAt = {};
      if (startDate) where.scheduledAt.gte = new Date(startDate);
      if (endDate) where.scheduledAt.lte = new Date(endDate);
    }
    if (doctorId) where.doctorId = doctorId;

    if (department) {
      const doctors = await prisma.doctor.findMany({
        where: { specialization: { contains: department, mode: 'insensitive' } },
        select: { id: true },
      });
      where.doctorId = { in: doctors.map((d) => d.id) };
    }

    const appointments = await prisma.appointment.findMany({
      where,
      include: {
        patient: { include: { user: { select: { firstName: true, lastName: true, dateOfBirth: true, gender: true } } } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } }, select: { specialization: true } } },
      },
      orderBy: { scheduledAt: 'asc' },
    });

    let grouped: Record<string, any[]> = {};
    if (groupBy) {
      appointments.forEach((apt) => {
        let key: string;
        const date = new Date(apt.scheduledAt);
        if (groupBy === 'day') key = date.toISOString().split('T')[0];
        else if (groupBy === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else if (groupBy === 'month') key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        else key = 'all';

        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(apt);
      });
    }

    const stats = {
      total: appointments.length,
      byStatus: appointments.reduce((acc, a) => ({ ...acc, [a.status]: (acc[a.status] || 0) + 1 }), {}),
      byType: appointments.reduce((acc, a) => ({ ...acc, [a.type]: (acc[a.type] || 0) + 1 }), {}),
      byDoctor: appointments.reduce((acc, a) => {
        const name = `Dr. ${a.doctor?.user?.firstName} ${a.doctor?.user?.lastName}`;
        return { ...acc, [name]: (acc[name] || 0) + 1 };
      }, {}),
      bySpecialization: appointments.reduce((acc, a) => {
        const spec = a.doctor?.specialization || 'Unknown';
        return { ...acc, [spec]: (acc[spec] || 0) + 1 };
      }, {}),
      averageDuration: appointments.length > 0 ? appointments.reduce((sum, a) => sum + a.duration, 0) / appointments.length : 0,
    };

    return reply.send({
      success: true,
      data: { appointments: grouped || appointments, stats },
    });
  });

  app.get('/revenue', {
    schema: reportQuerySchema,
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { startDate, endDate, groupBy } = request.query as any;

    const where: any = {};
    if (startDate || endDate) {
      where.paidAt = {};
      if (startDate) where.paidAt.gte = new Date(startDate);
      if (endDate) where.paidAt.lte = new Date(endDate);
    }

    const payments = await prisma.payment.findMany({
      where,
      include: {
        bill: {
          include: {
            patient: { include: { user: { select: { firstName: true, lastName: true } } } },
            appointment: { select: { id: true, type: true } },
            admission: { select: { id: true } },
          },
        },
      },
      orderBy: { paidAt: 'asc' },
    });

    let grouped: Record<string, any[]> = {};
    if (groupBy) {
      payments.forEach((pay) => {
        let key: string;
        const date = new Date(pay.paidAt);
        if (groupBy === 'day') key = date.toISOString().split('T')[0];
        else if (groupBy === 'week') {
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay());
          key = weekStart.toISOString().split('T')[0];
        } else if (groupBy === 'month') key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        else key = 'all';

        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(pay);
      });
    }

    const stats = {
      totalRevenue: payments.reduce((sum, p) => sum + Number(p.amount), 0),
      totalTransactions: payments.length,
      averageTransaction: payments.length > 0 ? payments.reduce((sum, p) => sum + Number(p.amount), 0) / payments.length : 0,
      byMethod: payments.reduce((acc, p) => ({ ...acc, [p.method]: (acc[p.method] || 0) + Number(p.amount) }), {}),
      byCategory: payments.reduce((acc, p) => {
        const cat = p.bill?.items[0]?.category || 'Other';
        return { ...acc, [cat]: (acc[cat] || 0) + Number(p.amount) };
      }, {}),
    };

    return reply.send({
      success: true,
      data: { payments: grouped || payments, stats },
    });
  });

  app.get('/patients', {
    schema: reportQuerySchema,
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { startDate, endDate } = request.query as any;

    const where: any = { deletedAt: null };
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt.gte = new Date(startDate);
      if (endDate) where.createdAt.lte = new Date(endDate);
    }

    const [patients, byGender, byBloodGroup, byAgeGroup] = await Promise.all([
      prisma.patient.findMany({
        where,
        include: { user: { select: { firstName: true, lastName: true, dateOfBirth: true, gender: true, bloodGroup: true } } },
      }),
      prisma.patient.groupBy({ by: ['user'], where: { deletedAt: null }, _count: true }),
      prisma.patient.groupBy({ by: ['user'], where: { deletedAt: null }, _count: true }),
      prisma.$queryRaw`
        SELECT
          CASE
            WHEN DATE_PART('year', AGE("user"."dateOfBirth")) < 18 THEN '0-17'
            WHEN DATE_PART('year', AGE("user"."dateOfBirth")) < 30 THEN '18-29'
            WHEN DATE_PART('year', AGE("user"."dateOfBirth")) < 45 THEN '30-44'
            WHEN DATE_PART('year', AGE("user"."dateOfBirth")) < 60 THEN '45-59'
            WHEN DATE_PART('year', AGE("user"."dateOfBirth")) < 75 THEN '60-74'
            ELSE '75+'
          END as age_group,
          COUNT(*) as count
        FROM "patients" p
        JOIN "users" u ON p."userId" = u.id
        WHERE p."deletedAt" IS NULL
        GROUP BY age_group
        ORDER BY age_group
      `,
    ]);

    return reply.send({
      success: true,
      data: {
        total: patients.length,
        byGender: {},
        byBloodGroup: {},
        byAgeGroup: byAgeGroup,
        recentPatients: patients.slice(0, 10),
      },
    });
  });

  app.get('/inventory', {
    schema: reportQuerySchema,
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const items = await prisma.inventoryItem.findMany({
      where: { isActive: true },
      include: { medication: { select: { name: true, requiresPrescription: true } } },
      orderBy: { name: 'asc' },
    });

    const stats = {
      totalItems: items.length,
      totalValue: items.reduce((sum, i) => sum + Number(i.sellingPrice) * i.quantity, 0),
      lowStock: items.filter((i) => i.quantity <= i.minimumStock).length,
      outOfStock: items.filter((i) => i.quantity <= 0).length,
      expiring: items.filter((i) => i.expiryDate && i.expiryDate <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) && i.expiryDate > new Date()).length,
      byCategory: items.reduce((acc, i) => ({ ...acc, [i.category]: (acc[i.category] || 0) + 1 }), {}),
      topValueItems: items.sort((a, b) => Number(b.sellingPrice) * b.quantity - Number(a.sellingPrice) * a.quantity).slice(0, 10),
    };

    return reply.send({
      success: true,
      data: { items, stats },
    });
  });

  app.get('/laboratory', {
    schema: reportQuerySchema,
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { startDate, endDate } = request.query as any;

    const where: any = {};
    if (startDate || endDate) {
      where.orderedAt = {};
      if (startDate) where.orderedAt.gte = new Date(startDate);
      if (endDate) where.orderedAt.lte = new Date(endDate);
    }

    const [orders, byStatus, byTest, byCategory] = await Promise.all([
      prisma.labOrder.findMany({
        where,
        include: { test: true, results: true, patient: { include: { user: { select: { firstName: true, lastName: true } } } } },
      }),
      prisma.labOrder.groupBy({ by: ['status'], where, _count: true }),
      prisma.labOrder.groupBy({ by: ['testId'], where, _count: true }),
      prisma.$queryRaw`
        SELECT lt.category, COUNT(lo.id) as count
        FROM lab_orders lo
        JOIN lab_tests lt ON lo."testId" = lt.id
        WHERE lo."deletedAt" IS NULL
        GROUP BY lt.category
      `,
    ]);

    const testNames = await prisma.labTest.findMany({
      where: { id: { in: byTest.map((t) => t.testId) } },
      select: { id: true, name: true },
    });

    return reply.send({
      success: true,
      data: {
        totalOrders: orders.length,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byTest: byTest.reduce((acc, t) => {
          const test = testNames.find((tn) => tn.id === t.testId);
          return { ...acc, [test?.name || t.testId]: t._count };
        }, {}),
        byCategory: byCategory,
        pendingResults: orders.filter((o) => o.status !== 'COMPLETED' && o.status !== 'CANCELLED').length,
      },
    });
  });

  app.get('/imaging', {
    schema: reportQuerySchema,
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { startDate, endDate } = request.query as any;

    const where: any = {};
    if (startDate || endDate) {
      where.orderedAt = {};
      if (startDate) where.orderedAt.gte = new Date(startDate);
      if (endDate) where.orderedAt.lte = new Date(endDate);
    }

    const [orders, byStatus, byModality, byBodyPart] = await Promise.all([
      prisma.imagingOrder.findMany({
        where,
        include: { modality: true, results: true },
      }),
      prisma.imagingOrder.groupBy({ by: ['status'], where, _count: true }),
      prisma.imagingOrder.groupBy({ by: ['modalityId'], where, _count: true }),
      prisma.imagingOrder.groupBy({ by: ['bodyPart'], where, _count: true }),
    ]);

    const modalityNames = await prisma.imagingModality.findMany({
      where: { id: { in: byModality.map((m) => m.modalityId) } },
      select: { id: true, name: true },
    });

    return reply.send({
      success: true,
      data: {
        totalOrders: orders.length,
        byStatus: byStatus.reduce((acc, s) => ({ ...acc, [s.status]: s._count }), {}),
        byModality: byModality.reduce((acc, m) => {
          const mod = modalityNames.find((mn) => mn.id === m.modalityId);
          return { ...acc, [mod?.name || m.modalityId]: m._count };
        }, {}),
        byBodyPart: byBodyPart.reduce((acc, b) => ({ ...acc, [b.bodyPart]: b._count }), {}),
        pendingReports: orders.filter((o) => o.results.some((r) => r.reportStatus === 'PENDING')).length,
      },
    });
  });

  app.get('/bed-occupancy', {
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const wards = await prisma.ward.findMany({
      where: { isActive: true },
      include: {
        beds: { select: { status: true } },
      },
    });

    const occupancy = wards.map((ward) => {
      const total = ward.beds.length;
      const occupied = ward.beds.filter((b) => b.status === 'OCCUPIED').length;
      const available = ward.beds.filter((b) => b.status === 'AVAILABLE').length;
      const cleaning = ward.beds.filter((b) => b.status === 'CLEANING').length;
      const maintenance = ward.beds.filter((b) => b.status === 'MAINTENANCE').length;

      return {
        wardId: ward.id,
        wardName: ward.name,
        wardType: ward.type,
        floor: ward.floor,
        totalBeds: total,
        occupied,
        available,
        cleaning,
        maintenance,
        occupancyRate: total > 0 ? Math.round((occupied / total) * 100) : 0,
      };
    });

    const summary = {
      totalBeds: wards.reduce((sum, w) => sum + w.capacity, 0),
      totalOccupied: occupancy.reduce((sum, w) => sum + w.occupied, 0),
      totalAvailable: occupancy.reduce((sum, w) => sum + w.available, 0),
      overallOccupancyRate: 0,
    };
    summary.overallOccupancyRate = summary.totalBeds > 0 ? Math.round((summary.totalOccupied / summary.totalBeds) * 100) : 0;

    return reply.send({
      success: true,
      data: { wards: occupancy, summary },
    });
  });

  app.post('/export/:type', {
    schema: z.object({
      params: z.object({ type: z.enum(['appointments', 'revenue', 'patients', 'inventory', 'laboratory', 'imaging', 'bed-occupancy']) }),
      body: exportQuerySchema.shape.query,
    }),
    preHandler: [requirePermission('reports:read')],
  }, async (request: AuthenticatedRequest, reply) => {
    const { type } = request.params as { type: string };
    const { format, ...filters } = request.body;

    // This would generate actual export files
    // For now, return the data that would be exported
    let data: any = {};

    switch (type) {
      case 'appointments':
        data = await (await app.inject({ method: 'GET', url: '/reports/appointments', query: filters })).json();
        break;
      case 'revenue':
        data = await (await app.inject({ method: 'GET', url: '/reports/revenue', query: filters })).json();
        break;
      case 'patients':
        data = await (await app.inject({ method: 'GET', url: '/reports/patients', query: filters })).json();
        break;
      case 'inventory':
        data = await (await app.inject({ method: 'GET', url: '/reports/inventory', query: filters })).json();
        break;
      case 'laboratory':
        data = await (await app.inject({ method: 'GET', url: '/reports/laboratory', query: filters })).json();
        break;
      case 'imaging':
        data = await (await app.inject({ method: 'GET', url: '/reports/imaging', query: filters })).json();
        break;
      case 'bed-occupancy':
        data = await (await app.inject({ method: 'GET', url: '/reports/bed-occupancy', query: filters })).json();
        break;
    }

    if (format === 'csv') {
      // Convert to CSV format
      reply.header('Content-Type', 'text/csv');
      reply.header('Content-Disposition', `attachment; filename="${type}-report-${new Date().toISOString().split('T')[0]}.csv"`);
      // Would need proper CSV conversion
      return reply.send('CSV export not yet implemented');
    }

    reply.header('Content-Type', 'application/json');
    reply.header('Content-Disposition', `attachment; filename="${type}-report-${new Date().toISOString().split('T')[0]}.json"`);

    return reply.send({
      success: true,
      data,
      exportedAt: new Date().toISOString(),
      filters,
    });
  });
}