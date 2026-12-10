export const USER_ROLES = [
  { value: 'SUPER_ADMIN', label: 'Super Administrator', description: 'Full system access' },
  { value: 'ADMIN', label: 'Administrator', description: 'Hospital administration' },
  { value: 'DOCTOR', label: 'Doctor', description: 'Clinical operations' },
  { value: 'NURSE', label: 'Nurse', description: 'Patient care' },
  { value: 'PHARMACIST', label: 'Pharmacist', description: 'Pharmacy operations' },
  { value: 'LAB_TECHNICIAN', label: 'Lab Technician', description: 'Laboratory operations' },
  { value: 'RECEPTIONIST', label: 'Receptionist', description: 'Front desk operations' },
  { value: 'BILLING_OFFICER', label: 'Billing Officer', description: 'Billing and payments' },
  { value: 'INVENTORY_MANAGER', label: 'Inventory Manager', description: 'Supply chain management' },
  { value: 'PATIENT', label: 'Patient', description: 'Patient portal access' },
  { value: 'INSURANCE_PROVIDER', label: 'Insurance Provider', description: 'Insurance claims processing' },
] as const;

export const USER_STATUS = [
  { value: 'ACTIVE', label: 'Active', color: 'success' },
  { value: 'INACTIVE', label: 'Inactive', color: 'secondary' },
  { value: 'SUSPENDED', label: 'Suspended', color: 'destructive' },
  { value: 'PENDING_VERIFICATION', label: 'Pending Verification', color: 'warning' },
] as const;

export const GENDER_OPTIONS = [
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
  { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
] as const;

export const BLOOD_GROUPS = [
  { value: 'A_POSITIVE', label: 'A+' },
  { value: 'A_NEGATIVE', label: 'A-' },
  { value: 'B_POSITIVE', label: 'B+' },
  { value: 'B_NEGATIVE', label: 'B-' },
  { value: 'AB_POSITIVE', label: 'AB+' },
  { value: 'AB_NEGATIVE', label: 'AB-' },
  { value: 'O_POSITIVE', label: 'O+' },
  { value: 'O_NEGATIVE', label: 'O-' },
] as const;

export const APPOINTMENT_STATUS = [
  { value: 'SCHEDULED', label: 'Scheduled', color: 'default' },
  { value: 'CONFIRMED', label: 'Confirmed', color: 'info' },
  { value: 'CHECKED_IN', label: 'Checked In', color: 'warning' },
  { value: 'IN_PROGRESS', label: 'In Progress', color: 'info' },
  { value: 'COMPLETED', label: 'Completed', color: 'success' },
  { value: 'CANCELLED', label: 'Cancelled', color: 'destructive' },
  { value: 'NO_SHOW', label: 'No Show', color: 'destructive' },
  { value: 'RESCHEDULED', label: 'Rescheduled', color: 'warning' },
] as const;

export const APPOINTMENT_TYPES = [
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'FOLLOW_UP', label: 'Follow-up' },
  { value: 'EMERGENCY', label: 'Emergency' },
  { value: 'TELEMEDICINE', label: 'Telemedicine' },
  { value: 'PROCEDURE', label: 'Procedure' },
  { value: 'SURGERY', label: 'Surgery' },
  { value: 'LAB_TEST', label: 'Lab Test' },
  { value: 'IMAGING', label: 'Imaging' },
  { value: 'VACCINATION', label: 'Vaccination' },
  { value: 'HEALTH_CHECKUP', label: 'Health Checkup' },
] as const;

export const PATIENT_STATUS = [
  { value: 'OUTPATIENT', label: 'Outpatient', color: 'default' },
  { value: 'INPATIENT', label: 'Inpatient', color: 'info' },
  { value: 'EMERGENCY', label: 'Emergency', color: 'destructive' },
  { value: 'DISCHARGED', label: 'Discharged', color: 'success' },
  { value: 'TRANSFERRED', label: 'Transferred', color: 'warning' },
  { value: 'DECEASED', label: 'Deceased', color: 'destructive' },
] as const;

export const BED_STATUS = [
  { value: 'AVAILABLE', label: 'Available', color: 'success' },
  { value: 'OCCUPIED', label: 'Occupied', color: 'destructive' },
  { value: 'RESERVED', label: 'Reserved', color: 'warning' },
  { value: 'MAINTENANCE', label: 'Maintenance', color: 'secondary' },
  { value: 'CLEANING', label: 'Cleaning', color: 'info' },
] as const;

export const WARD_TYPES = [
  { value: 'GENERAL', label: 'General Ward' },
  { value: 'PRIVATE', label: 'Private Room' },
  { value: 'SEMI_PRIVATE', label: 'Semi-Private Room' },
  { value: 'ICU', label: 'ICU' },
  { value: 'NICU', label: 'NICU' },
  { value: 'PICU', label: 'PICU' },
  { value: 'MATERNITY', label: 'Maternity Ward' },
  { value: 'PEDIATRIC', label: 'Pediatric Ward' },
  { value: 'EMERGENCY', label: 'Emergency Ward' },
  { value: 'ISOLATION', label: 'Isolation Ward' },
  { value: 'REHABILITATION', label: 'Rehabilitation Ward' },
] as const;

export const ORDER_STATUS = [
  { value: 'PENDING', label: 'Pending', color: 'warning' },
  { value: 'APPROVED', label: 'Approved', color: 'success' },
  { value: 'REJECTED', label: 'Rejected', color: 'destructive' },
  { value: 'IN_PROGRESS', label: 'In Progress', color: 'info' },
  { value: 'COMPLETED', label: 'Completed', color: 'success' },
  { value: 'CANCELLED', label: 'Cancelled', color: 'destructive' },
  { value: 'ON_HOLD', label: 'On Hold', color: 'secondary' },
] as const;

export const PRESCRIPTION_STATUS = [
  { value: 'ACTIVE', label: 'Active', color: 'success' },
  { value: 'COMPLETED', label: 'Completed', color: 'default' },
  { value: 'DISCONTINUED', label: 'Discontinued', color: 'destructive' },
  { value: 'ON_HOLD', label: 'On Hold', color: 'warning' },
  { value: 'EXPIRED', label: 'Expired', color: 'secondary' },
] as const;

export const MEDICATION_ROUTES = [
  { value: 'ORAL', label: 'Oral' },
  { value: 'INTRAVENOUS', label: 'Intravenous (IV)' },
  { value: 'INTRAMUSCULAR', label: 'Intramuscular (IM)' },
  { value: 'SUBCUTANEOUS', label: 'Subcutaneous (SC)' },
  { value: 'TOPICAL', label: 'Topical' },
  { value: 'INHALATION', label: 'Inhalation' },
  { value: 'SUBLINGUAL', label: 'Sublingual' },
  { value: 'RECTAL', label: 'Rectal' },
  { value: 'TRANSDERMAL', label: 'Transdermal' },
  { value: 'NASAL', label: 'Nasal' },
  { value: 'OPHTHALMIC', label: 'Ophthalmic' },
  { value: 'OTIC', label: 'Otic' },
] as const;

export const LAB_TEST_STATUS = [
  { value: 'ORDERED', label: 'Ordered', color: 'default' },
  { value: 'SAMPLE_COLLECTED', label: 'Sample Collected', color: 'info' },
  { value: 'IN_PROGRESS', label: 'In Progress', color: 'warning' },
  { value: 'COMPLETED', label: 'Completed', color: 'success' },
  { value: 'VERIFIED', label: 'Verified', color: 'success' },
  { value: 'CANCELLED', label: 'Cancelled', color: 'destructive' },
  { value: 'REJECTED', label: 'Rejected', color: 'destructive' },
] as const;

export const IMAGING_STATUS = [
  { value: 'ORDERED', label: 'Ordered', color: 'default' },
  { value: 'SCHEDULED', label: 'Scheduled', color: 'info' },
  { value: 'IN_PROGRESS', label: 'In Progress', color: 'warning' },
  { value: 'COMPLETED', label: 'Completed', color: 'success' },
  { value: 'REPORTED', label: 'Reported', color: 'success' },
  { value: 'CANCELLED', label: 'Cancelled', color: 'destructive' },
] as const;

export const BILLING_STATUS = [
  { value: 'PENDING', label: 'Pending', color: 'warning' },
  { value: 'PARTIAL', label: 'Partially Paid', color: 'info' },
  { value: 'PAID', label: 'Paid', color: 'success' },
  { value: 'OVERDUE', label: 'Overdue', color: 'destructive' },
  { value: 'CANCELLED', label: 'Cancelled', color: 'destructive' },
  { value: 'REFUNDED', label: 'Refunded', color: 'secondary' },
  { value: 'WRITTEN_OFF', label: 'Written Off', color: 'secondary' },
] as const;

export const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Cash' },
  { value: 'CARD', label: 'Card' },
  { value: 'UPI', label: 'UPI' },
  { value: 'NET_BANKING', label: 'Net Banking' },
  { value: 'INSURANCE', label: 'Insurance' },
  { value: 'WALLET', label: 'Wallet' },
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
] as const;

export const INVENTORY_CATEGORIES = [
  { value: 'MEDICATION', label: 'Medication' },
  { value: 'MEDICAL_SUPPLY', label: 'Medical Supply' },
  { value: 'EQUIPMENT', label: 'Equipment' },
  { value: 'CONSUMABLE', label: 'Consumable' },
  { value: 'SURGICAL_INSTRUMENT', label: 'Surgical Instrument' },
  { value: 'PPE', label: 'PPE' },
  { value: 'LAB_REAGENT', label: 'Lab Reagent' },
  { value: 'IMAGING_SUPPLY', label: 'Imaging Supply' },
  { value: 'FOOD_SERVICE', label: 'Food Service' },
  { value: 'HOUSEKEEPING', label: 'Housekeeping' },
  { value: 'OFFICE_SUPPLY', label: 'Office Supply' },
  { value: 'OTHER', label: 'Other' },
] as const;

export const STOCK_MOVEMENT_TYPES = [
  { value: 'PURCHASE', label: 'Purchase' },
  { value: 'SALE', label: 'Sale' },
  { value: 'TRANSFER_IN', label: 'Transfer In' },
  { value: 'TRANSFER_OUT', label: 'Transfer Out' },
  { value: 'ADJUSTMENT', label: 'Adjustment' },
  { value: 'RETURN', label: 'Return' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'DAMAGED', label: 'Damaged' },
  { value: 'CONSUMPTION', label: 'Consumption' },
] as const;

export const INSURANCE_CLAIM_STATUS = [
  { value: 'SUBMITTED', label: 'Submitted', color: 'info' },
  { value: 'UNDER_REVIEW', label: 'Under Review', color: 'warning' },
  { value: 'APPROVED', label: 'Approved', color: 'success' },
  { value: 'PARTIALLY_APPROVED', label: 'Partially Approved', color: 'warning' },
  { value: 'REJECTED', label: 'Rejected', color: 'destructive' },
  { value: 'APPEALED', label: 'Appealed', color: 'info' },
  { value: 'PAID', label: 'Paid', color: 'success' },
  { value: 'CLOSED', label: 'Closed', color: 'default' },
] as const;

export const NOTIFICATION_TYPES = [
  { value: 'APPOINTMENT_REMINDER', label: 'Appointment Reminder' },
  { value: 'APPOINTMENT_CONFIRMATION', label: 'Appointment Confirmation' },
  { value: 'APPOINTMENT_CANCELLATION', label: 'Appointment Cancellation' },
  { value: 'PRESCRIPTION_READY', label: 'Prescription Ready' },
  { value: 'LAB_RESULTS_READY', label: 'Lab Results Ready' },
  { value: 'IMAGING_RESULTS_READY', label: 'Imaging Results Ready' },
  { value: 'BILL_GENERATED', label: 'Bill Generated' },
  { value: 'PAYMENT_RECEIVED', label: 'Payment Received' },
  { value: 'PAYMENT_OVERDUE', label: 'Payment Overdue' },
  { value: 'ADMISSION_CONFIRMATION', label: 'Admission Confirmation' },
  { value: 'DISCHARGE_SUMMARY', label: 'Discharge Summary' },
  { value: 'MEDICATION_REMINDER', label: 'Medication Reminder' },
  { value: 'VACCINATION_REMINDER', label: 'Vaccination Reminder' },
  { value: 'SYSTEM_ALERT', label: 'System Alert' },
  { value: 'CUSTOM', label: 'Custom' },
] as const;

export const NOTIFICATION_CHANNELS = [
  { value: 'EMAIL', label: 'Email' },
  { value: 'SMS', label: 'SMS' },
  { value: 'PUSH', label: 'Push Notification' },
  { value: 'IN_APP', label: 'In-App' },
  { value: 'WHATSAPP', label: 'WhatsApp' },
] as const;

export const AUDIT_ACTIONS = [
  { value: 'CREATE', label: 'Create' },
  { value: 'READ', label: 'Read' },
  { value: 'UPDATE', label: 'Update' },
  { value: 'DELETE', label: 'Delete' },
  { value: 'LOGIN', label: 'Login' },
  { value: 'LOGOUT', label: 'Logout' },
  { value: 'EXPORT', label: 'Export' },
  { value: 'IMPORT', label: 'Import' },
  { value: 'PRINT', label: 'Print' },
  { value: 'SHARE', label: 'Share' },
  { value: 'APPROVE', label: 'Approve' },
  { value: 'REJECT', label: 'Reject' },
] as const;

export const ALLERGY_SEVERITIES = [
  { value: 'MILD', label: 'Mild', color: 'info' },
  { value: 'MODERATE', label: 'Moderate', color: 'warning' },
  { value: 'SEVERE', label: 'Severe', color: 'destructive' },
  { value: 'LIFE_THREATENING', label: 'Life Threatening', color: 'destructive' },
] as const;

export const ALLERGY_TYPES = [
  { value: 'DRUG', label: 'Drug' },
  { value: 'FOOD', label: 'Food' },
  { value: 'ENVIRONMENTAL', label: 'Environmental' },
  { value: 'LATEX', label: 'Latex' },
  { value: 'OTHER', label: 'Other' },
] as const;

export const VITAL_SIGN_RANGES = {
  temperature: { min: 35.0, max: 42.0, unit: '°C', normalMin: 36.1, normalMax: 37.2 },
  heartRate: { min: 30, max: 200, unit: 'bpm', normalMin: 60, normalMax: 100 },
  respiratoryRate: { min: 5, max: 60, unit: '/min', normalMin: 12, normalMax: 20 },
  systolicBP: { min: 50, max: 250, unit: 'mmHg', normalMin: 90, normalMax: 120 },
  diastolicBP: { min: 30, max: 150, unit: 'mmHg', normalMin: 60, normalMax: 80 },
  oxygenSaturation: { min: 50, max: 100, unit: '%', normalMin: 95, normalMax: 100 },
  weight: { min: 0.5, max: 300, unit: 'kg' },
  height: { min: 30, max: 250, unit: 'cm' },
  bmi: { min: 10, max: 60, unit: 'kg/m²', normalMin: 18.5, normalMax: 24.9 },
  painScore: { min: 0, max: 10, unit: '/10' },
};

export const CONSCIOUSNESS_LEVELS = [
  'Alert',
  'Voice',
  'Pain',
  'Unresponsive',
  'Confused',
  'Drowsy',
  'Stupor',
  'Coma',
] as const;

export const ICD10_CATEGORIES = [
  'A00-B99', // Infectious diseases
  'C00-D49', // Neoplasms
  'D50-D89', // Blood diseases
  'E00-E89', // Endocrine
  'F00-F99', // Mental disorders
  'G00-G99', // Nervous system
  'H00-H59', // Eye diseases
  'H60-H95', // Ear diseases
  'I00-I99', // Circulatory system
  'J00-J99', // Respiratory system
  'K00-K95', // Digestive system
  'L00-L99', // Skin diseases
  'M00-M99', // Musculoskeletal
  'N00-N99', // Genitourinary
  'O00-O9A', // Pregnancy
  'P00-P96', // Perinatal
  'Q00-Q99', // Congenital
  'R00-R99', // Symptoms
  'S00-T88', // Injury
  'V00-Y99', // External causes
  'Z00-Z99', // Health status
] as const;

export const PAGINATION_DEFAULTS = {
  page: 1,
  limit: 20,
  maxLimit: 100,
};

export const SEARCH_DEFAULTS = {
  minLength: 2,
  debounceMs: 300,
};

export const FILE_UPLOAD = {
  maxSize: 10 * 1024 * 1024, // 10MB
  allowedTypes: [
    'image/jpeg',
    'image/png',
    'image/gif',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  allowedExtensions: ['.jpg', '.jpeg', '.png', '.gif', '.pdf', '.doc', '.docx'],
};

export const TOKEN_DEFAULTS = {
  accessTokenExpiry: '15m',
  refreshTokenExpiry: '7d',
  rememberMeAccessExpiry: '30d',
  rememberMeRefreshExpiry: '90d',
};

export const RATE_LIMIT_DEFAULTS = {
  windowMs: 60 * 1000, // 1 minute
  maxRequests: 100,
  loginMaxRequests: 5,
  registerMaxRequests: 3,
  passwordResetMaxRequests: 2,
};

export const PASSWORD_DEFAULTS = {
  minLength: 8,
  maxLength: 128,
  bcryptRounds: 12,
  requireUppercase: true,
  requireLowercase: true,
  requireNumbers: true,
  requireSpecialChars: true,
};

export const SESSION_DEFAULTS = {
  maxSessionsPerUser: 5,
  sessionExpiry: 7 * 24 * 60 * 60 * 1000, // 7 days
  rememberMeExpiry: 90 * 24 * 60 * 60 * 1000, // 90 days
};

export const MFA_DEFAULTS = {
  backupCodesCount: 10,
  backupCodeLength: 8,
  totpDigits: 6,
  totpPeriod: 30,
};