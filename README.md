# Healthcare Platform - Comprehensive Hospital Management System

A full-featured, enterprise-grade hospital management system built with modern technologies.

## 🏥 Features

### Core Modules
- **Patient Management** - Complete patient records, demographics, allergies, immunizations, family history
- **Doctor Management** - Physician profiles, schedules, specializations, availability
- **Appointment Scheduling** - Multi-provider scheduling, reminders, check-in, telemedicine support
- **Inpatient Admissions** - Bed management, ward assignments, transfers, discharge planning
- **Pharmacy** - Prescription management, dispensing, inventory, controlled substances
- **Laboratory** - Test ordering, sample tracking, results management, reference ranges
- **Imaging/Radiology** - Modality management, order tracking, PACS integration ready
- **Billing & Payments** - Invoice generation, insurance claims, payment processing, reports
- **Inventory Management** - Stock tracking, purchase orders, vendors, expiry management
- **Insurance** - Provider management, policy tracking, claim submission, adjudication
- **Notifications** - Multi-channel (email, SMS, push, in-app) with templates
- **Reporting & Analytics** - Dashboards, custom reports, data export

### Technical Features
- **Role-Based Access Control** - 11 user roles with granular permissions
- **Audit Logging** - Comprehensive audit trail for all actions
- **Multi-Factor Authentication** - TOTP and backup codes
- **API Documentation** - OpenAPI/Swagger with interactive UI
- **Real-time Updates** - WebSocket support for live data
- **Docker & Kubernetes Ready** - Production-grade deployment configs
- **CI/CD Pipeline** - GitHub Actions with security scanning
- **Comprehensive Testing** - Unit, integration, and E2E tests

## 🛠 Tech Stack

### Backend
- **Runtime**: Node.js 20+ with TypeScript
- **Framework**: Fastify (high-performance, low overhead)
- **Database**: PostgreSQL 16 with Prisma ORM
- **Cache**: Redis 7
- **Authentication**: JWT with refresh tokens, bcrypt, Argon2
- **Validation**: Zod schema validation
- **Logging**: Pino structured logging
- **API Docs**: Swagger/OpenAPI 3.0

### Frontend
- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite 5
- **Routing**: React Router 6
- **State Management**: TanStack Query (React Query)
- **UI Components**: Radix UI primitives + Tailwind CSS
- **Forms**: React Hook Form + Zod
- **Charts**: Recharts
- **Testing**: Vitest + React Testing Library

### DevOps
- **Containerization**: Docker multi-stage builds
- **Orchestration**: Kubernetes manifests
- **CI/CD**: GitHub Actions
- **Security**: Trivy scanning, npm audit
- **Monitoring**: Prometheus metrics, health checks

## 🚀 Quick Start

### Prerequisites
- Node.js 20+
- Docker & Docker Compose
- PostgreSQL 16 (or use Docker)
- Redis 7 (or use Docker)

### Development Setup

1. **Clone and install dependencies**
```bash
git clone https://github.com/your-org/healthcare-platform.git
cd healthcare-platform
npm install
```

2. **Configure environment**
```bash
cp .env.example .env
# Edit .env with your configuration
```

3. **Start infrastructure**
```bash
npm run docker:up
```

4. **Run database migrations**
```bash
npm run db:migrate
```

5. **Seed development data**
```bash
npm run db:seed
```

6. **Start development servers**
```bash
npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000
- API Documentation: http://localhost:3000/documentation

### Production Deployment

1. **Build Docker images**
```bash
docker-compose -f infra/docker/docker-compose.yml build
```

2. **Deploy to Kubernetes**
```bash
kubectl apply -f infra/kubernetes/
```

## 📁 Project Structure

```
healthcare-platform/
├── packages/
│   ├── backend/           # Fastify API server
│   ├── frontend/          # React application
│   ├── shared-types/      # Shared TypeScript types
│   ├── shared-utils/      # Shared utilities
│   ├── shared-constants/  # Shared constants
│   ├── database/          # Prisma schema & migrations
│   └── docs/              # Documentation
├── infra/
│   ├── docker/            # Docker configurations
│   └── kubernetes/        # K8s manifests
├── .github/workflows/     # CI/CD pipelines
└── README.md
```

## 🔐 User Roles & Permissions

| Role | Description |
|------|-------------|
| SUPER_ADMIN | Full system access |
| ADMIN | Hospital administration |
| DOCTOR | Clinical operations |
| NURSE | Patient care |
| PHARMACIST | Pharmacy operations |
| LAB_TECHNICIAN | Laboratory operations |
| RECEPTIONIST | Front desk |
| BILLING_OFFICER | Billing & payments |
| INVENTORY_MANAGER | Supply chain |
| PATIENT | Patient portal |
| INSURANCE_PROVIDER | Insurance claims |

## 📚 API Documentation

Interactive API documentation is available at `/documentation` when running the backend.

Key endpoints:
- `POST /auth/login` - User authentication
- `GET /patients` - List patients
- `POST /appointments` - Schedule appointment
- `GET /doctors/:id/schedule` - Doctor availability
- `POST /pharmacy/dispense` - Dispense medication
- `GET /reports/dashboard` - Dashboard statistics

## 🧪 Testing

```bash
# Run all tests
npm test

# Run backend tests
npm run test:backend

# Run frontend tests
npm run test:frontend

# Generate coverage report
npm run test:coverage
```

## 🔒 Security

- All passwords hashed with bcrypt (12 rounds)
- JWT tokens with short expiry (15min) + refresh tokens
- Rate limiting on all endpoints
- Helmet.js for security headers
- CORS configured for specific origins
- Input validation with Zod
- SQL injection prevention via Prisma
- Audit logging for all data modifications

## 📄 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run tests and linting
5. Submit a pull request

## 📞 Support

For support, email support@healthcare-platform.com or create an issue on GitHub.