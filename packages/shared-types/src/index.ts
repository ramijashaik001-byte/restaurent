export type UserRole =
  | 'SUPER_ADMIN'
  | 'ADMIN'
  | 'DOCTOR'
  | 'NURSE'
  | 'PHARMACIST'
  | 'LAB_TECHNICIAN'
  | 'RECEPTIONIST'
  | 'BILLING_OFFICER'
  | 'INVENTORY_MANAGER'
  | 'PATIENT'
  | 'INSURANCE_PROVIDER';

export type UserStatus =
  | 'ACTIVE'
  | 'INACTIVE'
  | 'SUSPENDED'
  | 'PENDING_VERIFICATION';

export type Gender =
  | 'MALE'
  | 'FEMALE'
  | 'OTHER'
  | 'PREFER_NOT_TO_SAY';

export type BloodGroup =
  | 'A_POSITIVE'
  | 'A_NEGATIVE'
  | 'B_POSITIVE'
  | 'B_NEGATIVE'
  | 'AB_POSITIVE'
  | 'AB_NEGATIVE'
  | 'O_POSITIVE'
  | 'O_NEGATIVE';

export type AppointmentStatus =
  | 'SCHEDULED'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'RESCHEDULED';

export type AppointmentType =
  | 'CONSULTATION'
  | 'FOLLOW_UP'
  | 'EMERGENCY'
  | 'TELEMEDICINE'
  | 'PROCEDURE'
  | 'SURGERY'
  | 'LAB_TEST'
  | 'IMAGING'
  | 'VACCINATION'
  | 'HEALTH_CHECKUP';

export type PatientStatus =
  | 'OUTPATIENT'
  | 'INPATIENT'
  | 'EMERGENCY'
  | 'DISCHARGED'
  | 'TRANSFERRED'
  | 'DECEASED';

export type BedStatus =
  | 'AVAILABLE'
  | 'OCCUPIED'
  | 'RESERVED'
  | 'MAINTENANCE'
  | 'CLEANING';

export type WardType =
  | 'GENERAL'
  | 'PRIVATE'
  | 'SEMI_PRIVATE'
  | 'ICU'
  | 'NICU'
  | 'PICU'
  | 'MATERNITY'
  | 'PEDIATRIC'
  | 'EMERGENCY'
  | 'ISOLATION'
  | 'REHABILITATION';

export type OrderStatus =
  | 'PENDING'
  | 'APPROVED'
  | 'REJECTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'ON_HOLD';

export type PrescriptionStatus =
  | 'ACTIVE'
  | 'COMPLETED'
  | 'DISCONTINUED'
  | 'ON_HOLD'
  | 'EXPIRED';

export type MedicationRoute =
  | 'ORAL'
  | 'INTRAVENOUS'
  | 'INTRAMUSCULAR'
  | 'SUBCUTANEOUS'
  | 'TOPICAL'
  | 'INHALATION'
  | 'SUBLINGUAL'
  | 'RECTAL'
  | 'TRANSDERMAL'
  | 'NASAL'
  | 'OPHTHALMIC'
  | 'OTIC';

export type LabTestStatus =
  | 'ORDERED'
  | 'SAMPLE_COLLECTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'VERIFIED'
  | 'CANCELLED'
  | 'REJECTED';

export type ImagingStatus =
  | 'ORDERED'
  | 'SCHEDULED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'REPORTED'
  | 'CANCELLED';

export type BillingStatus =
  | 'PENDING'
  | 'PARTIAL'
  | 'PAID'
  | 'OVERDUE'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'WRITTEN_OFF';

export type PaymentMethod =
  | 'CASH'
  | 'CARD'
  | 'UPI'
  | 'NET_BANKING'
  | 'INSURANCE'
  | 'WALLET'
  | 'CHEQUE'
  | 'BANK_TRANSFER';

export type InventoryCategory =
  | 'MEDICATION'
  | 'MEDICAL_SUPPLY'
  | 'EQUIPMENT'
  | 'CONSUMABLE'
  | 'SURGICAL_INSTRUMENT'
  | 'PPE'
  | 'LAB_REAGENT'
  | 'IMAGING_SUPPLY'
  | 'FOOD_SERVICE'
  | 'HOUSEKEEPING'
  | 'OFFICE_SUPPLY'
  | 'OTHER';

export type StockMovementType =
  | 'PURCHASE'
  | 'SALE'
  | 'TRANSFER_IN'
  | 'TRANSFER_OUT'
  | 'ADJUSTMENT'
  | 'RETURN'
  | 'EXPIRED'
  | 'DAMAGED'
  | 'CONSUMPTION';

export type InsuranceClaimStatus =
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'PARTIALLY_APPROVED'
  | 'REJECTED'
  | 'APPEALED'
  | 'PAID'
  | 'CLOSED';

export type NotificationType =
  | 'APPOINTMENT_REMINDER'
  | 'APPOINTMENT_CONFIRMATION'
  | 'APPOINTMENT_CANCELLATION'
  | 'PRESCRIPTION_READY'
  | 'LAB_RESULTS_READY'
  | 'IMAGING_RESULTS_READY'
  | 'BILL_GENERATED'
  | 'PAYMENT_RECEIVED'
  | 'PAYMENT_OVERDUE'
  | 'ADMISSION_CONFIRMATION'
  | 'DISCHARGE_SUMMARY'
  | 'MEDICATION_REMINDER'
  | 'VACCINATION_REMINDER'
  | 'SYSTEM_ALERT'
  | 'CUSTOM';

export type NotificationChannel =
  | 'EMAIL'
  | 'SMS'
  | 'PUSH'
  | 'IN_APP'
  | 'WHATSAPP';

export type AuditAction =
  | 'CREATE'
  | 'READ'
  | 'UPDATE'
  | 'DELETE'
  | 'LOGIN'
  | 'LOGOUT'
  | 'EXPORT'
  | 'IMPORT'
  | 'PRINT'
  | 'SHARE'
  | 'APPROVE'
  | 'REJECT';

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  error?: string;
  data?: T;
  details?: Array<{
    field: string;
    message: string;
    code: string;
  }>;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface PaginationParams {
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface SearchParams extends PaginationParams {
  search?: string;
}

export interface DateRangeParams {
  startDate?: string;
  endDate?: string;
}