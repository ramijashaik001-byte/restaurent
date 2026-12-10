import { PrismaClient, UserRole, UserStatus, Gender, BloodGroup, WardType, BedStatus, InventoryCategory } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  console.log('🌱 Seeding database...');

  // Clean existing data (in development only)
  if (process.env.NODE_ENV !== 'production') {
    await cleanDatabase();
  }

  // Create system settings
  await createSystemSettings();

  // Create admin user
  const adminUser = await createAdminUser();

  // Create sample doctors
  const doctors = await createDoctors();

  // Create sample nurses
  const nurses = await createNurses();

  // Create sample pharmacist
  const pharmacist = await createPharmacist();

  // Create sample lab technician
  const labTech = await createLabTechnician();

  // Create sample receptionist
  const receptionist = await createReceptionist();

  // Create sample billing officer
  const billingOfficer = await createBillingOfficer();

  // Create sample inventory manager
  const inventoryManager = await createInventoryManager();

  // Create wards and beds
  await createWardsAndBeds();

  // Create medications
  await createMedications();

  // Create lab tests
  await createLabTests();

  // Create imaging modalities
  await createImagingModalities();

  // Create inventory items
  await createInventoryItems();

  // Create vendors
  await createVendors();

  // Create insurance providers
  await createInsuranceProviders();

  // Create sample patients
  await createPatients(doctors);

  console.log('✅ Database seeding complete!');
}

async function cleanDatabase() {
  console.log('🧹 Cleaning existing data...');
  const tables = [
    'audit_logs', 'notifications', 'stock_movements', 'purchase_order_items',
    'purchase_orders', 'vendors', 'inventory_items', 'medications',
    'dispensing_logs', 'prescription_medications', 'prescriptions',
    'imaging_results', 'imaging_orders', 'imaging_modalities',
    'lab_results', 'lab_orders', 'lab_tests',
    'vital_signs', 'patient_assignments', 'medication_orders',
    'surgeries', 'patient_notes', 'medical_records', 'patient_allergies',
    'immunizations', 'family_members', 'payments', 'bill_items', 'bills',
    'insurance_claims', 'insurance_policies', 'insurance_providers',
    'appointments', 'doctor_schedules', 'admissions', 'beds', 'wards',
    'patients', 'doctors', 'nurses', 'pharmacists', 'lab_technicians',
    'receptionists', 'billing_officers', 'inventory_managers', 'admins',
    'sessions', 'users', 'system_settings'
  ];

  for (const table of tables) {
    try {
      await prisma.$executeRawUnsafe(`TRUNCATE TABLE "${table}" RESTART IDENTITY CASCADE;`);
    } catch {
      // Table might not exist
    }
  }
}

async function createSystemSettings() {
  const settings = [
    { key: 'hospital_name', value: 'Healthcare Platform Hospital', category: 'general', isPublic: true, description: 'Hospital display name' },
    { key: 'hospital_address', value: '123 Healthcare Ave, Medical City', category: 'general', isPublic: true, description: 'Hospital address' },
    { key: 'hospital_phone', value: '+1-555-HEALTH', category: 'general', isPublic: true, description: 'Hospital phone number' },
    { key: 'hospital_email', value: 'info@healthcare-platform.com', category: 'general', isPublic: true, description: 'Hospital email' },
    { key: 'appointment_slot_duration', value: 30, category: 'appointments', isPublic: false, description: 'Default appointment slot duration in minutes' },
    { key: 'max_appointments_per_slot', value: 1, category: 'appointments', isPublic: false, description: 'Maximum appointments per time slot' },
    { key: 'enable_telemedicine', value: true, category: 'features', isPublic: false, description: 'Enable telemedicine appointments' },
    { key: 'enable_patient_portal', value: true, category: 'features', isPublic: false, description: 'Enable patient portal access' },
    { key: 'default_currency', value: 'INR', category: 'billing', isPublic: true, description: 'Default currency' },
    { key: 'tax_rate', value: 18, category: 'billing', isPublic: false, description: 'Default tax rate percentage' },
    { key: 'low_stock_threshold_days', value: 30, category: 'inventory', isPublic: false, description: 'Days before expiry to flag as low stock' },
    { key: 'auto_reorder_enabled', value: false, category: 'inventory', isPublic: false, description: 'Enable automatic reordering' },
  ];

  for (const setting of settings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: setting,
      create: setting,
    });
  }
}

async function createAdminUser() {
  const passwordHash = await bcrypt.hash('Admin@123', 12);

  const user = await prisma.user.upsert({
    where: { email: 'admin@hospital.com' },
    update: {},
    create: {
      email: 'admin@hospital.com',
      passwordHash,
      firstName: 'System',
      lastName: 'Administrator',
      role: UserRole.SUPER_ADMIN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
      phoneVerified: true,
    },
  });

  await prisma.admin.create({
    data: {
      userId: user.id,
      employeeId: 'ADM001',
      department: 'Administration',
      permissions: { all: true },
    },
  });

  console.log('✅ Admin user created');
  return user;
}

async function createDoctors() {
  const doctorsData = [
    { firstName: 'Rajesh', lastName: 'Kumar', specialization: 'Cardiology', subSpecialization: 'Interventional Cardiology', licenseNumber: 'MC12345', employeeId: 'DOC001', consultationFee: 1500, experienceYears: 15, qualification: ['MBBS', 'MD (Internal Medicine)', 'DM (Cardiology)'], languages: ['English', 'Hindi', 'Tamil'] },
    { firstName: 'Priya', lastName: 'Sharma', specialization: 'Neurology', subSpecialization: 'Stroke Medicine', licenseNumber: 'MC12346', employeeId: 'DOC002', consultationFee: 1800, experienceYears: 12, qualification: ['MBBS', 'MD (Medicine)', 'DM (Neurology)'], languages: ['English', 'Hindi', 'Marathi'] },
    { firstName: 'Amit', lastName: 'Patel', specialization: 'Orthopedics', subSpecialization: 'Joint Replacement', licenseNumber: 'MC12347', employeeId: 'DOC003', consultationFee: 1200, experienceYears: 10, qualification: ['MBBS', 'MS (Orthopedics)', 'Fellowship (Joint Replacement)'], languages: ['English', 'Hindi', 'Gujarati'] },
    { firstName: 'Sunita', lastName: 'Reddy', specialization: 'Pediatrics', subSpecialization: 'Neonatology', licenseNumber: 'MC12348', employeeId: 'DOC004', consultationFee: 1000, experienceYears: 8, qualification: ['MBBS', 'MD (Pediatrics)', 'Fellowship (Neonatology)'], languages: ['English', 'Hindi', 'Telugu'] },
    { firstName: 'Vikram', lastName: 'Singh', specialization: 'General Surgery', subSpecialization: 'Laparoscopic Surgery', licenseNumber: 'MC12349', employeeId: 'DOC005', consultationFee: 1300, experienceYears: 14, qualification: ['MBBS', 'MS (General Surgery)', 'Fellowship (Minimal Access Surgery)'], languages: ['English', 'Hindi', 'Punjabi'] },
  ];

  const doctors = [];
  for (const doc of doctorsData) {
    const passwordHash = await bcrypt.hash('Doctor@123', 12);
    const user = await prisma.user.create({
      data: {
        email: `${doc.firstName.toLowerCase()}.${doc.lastName.toLowerCase()}@hospital.com`,
        passwordHash,
        firstName: doc.firstName,
        lastName: doc.lastName,
        role: UserRole.DOCTOR,
        status: UserStatus.ACTIVE,
        emailVerified: true,
      },
    });

    const doctor = await prisma.doctor.create({
      data: {
        userId: user.id,
        employeeId: doc.employeeId,
        licenseNumber: doc.licenseNumber,
        specialization: doc.specialization,
        subSpecialization: doc.subSpecialization,
        qualification: doc.qualification,
        experienceYears: doc.experienceYears,
        consultationFee: doc.consultationFee,
        languages: doc.languages,
        isAvailable: true,
        availableDays: { mon: true, tue: true, wed: true, thu: true, fri: true, sat: true, sun: false },
        availableHours: { start: '09:00', end: '17:00' },
      },
    });
    doctors.push(doctor);
  }

  console.log('✅ Doctors created');
  return doctors;
}

async function createNurses() {
  const nursesData = [
    { firstName: 'Mary', lastName: 'Joseph', department: 'ICU', shift: 'MORNING', employeeId: 'NUR001', licenseNumber: 'NUR12345', experienceYears: 8, qualifications: ['BSc Nursing', 'CCRN'] },
    { firstName: 'Anita', lastName: 'Desai', department: 'Emergency', shift: 'NIGHT', employeeId: 'NUR002', licenseNumber: 'NUR12346', experienceYears: 6, qualifications: ['GNM', 'ACLS'] },
    { firstName: 'Kavita', lastName: 'Nair', department: 'Pediatrics', shift: 'EVENING', employeeId: 'NUR003', licenseNumber: 'NUR12347', experienceYears: 5, qualifications: ['BSc Nursing', 'PALS'] },
  ];

  for (const nur of nursesData) {
    const passwordHash = await bcrypt.hash('Nurse@123', 12);
    const user = await prisma.user.create({
      data: {
        email: `${nur.firstName.toLowerCase()}.${nur.lastName.toLowerCase()}@hospital.com`,
        passwordHash,
        firstName: nur.firstName,
        lastName: nur.lastName,
        role: UserRole.NURSE,
        status: UserStatus.ACTIVE,
        emailVerified: true,
      },
    });

    await prisma.nurse.create({
      data: {
        userId: user.id,
        employeeId: nur.employeeId,
        licenseNumber: nur.licenseNumber,
        department: nur.department,
        shift: nur.shift,
        qualifications: nur.qualifications,
        experienceYears: nur.experienceYears,
      },
    });
  }

  console.log('✅ Nurses created');
}

async function createPharmacist() {
  const passwordHash = await bcrypt.hash('Pharmacist@123', 12);
  const user = await prisma.user.create({
    data: {
      email: 'pharmacist@hospital.com',
      passwordHash,
      firstName: 'Ramesh',
      lastName: 'Gupta',
      role: UserRole.PHARMACIST,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.pharmacist.create({
    data: {
      userId: user.id,
      employeeId: 'PHA001',
      licenseNumber: 'PHA12345',
    },
  });

  console.log('✅ Pharmacist created');
}

async function createLabTechnician() {
  const passwordHash = await bcrypt.hash('Labtech@123', 12);
  const user = await prisma.user.create({
    data: {
      email: 'labtech@hospital.com',
      passwordHash,
      firstName: 'Suresh',
      lastName: 'Kumar',
      role: UserRole.LAB_TECHNICIAN,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.labTechnician.create({
    data: {
      userId: user.id,
      employeeId: 'LAB001',
      department: 'Pathology',
      specializations: ['Hematology', 'Biochemistry', 'Microbiology'],
    },
  });

  console.log('✅ Lab technician created');
}

async function createReceptionist() {
  const passwordHash = await bcrypt.hash('Reception@123', 12);
  const user = await prisma.user.create({
    data: {
      email: 'reception@hospital.com',
      passwordHash,
      firstName: 'Pooja',
      lastName: 'Mehta',
      role: UserRole.RECEPTIONIST,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.receptionist.create({
    data: {
      userId: user.id,
      employeeId: 'REC001',
      department: 'Front Desk',
      shift: 'MORNING',
    },
  });

  console.log('✅ Receptionist created');
}

async function createBillingOfficer() {
  const passwordHash = await bcrypt.hash('Billing@123', 12);
  const user = await prisma.user.create({
    data: {
      email: 'billing@hospital.com',
      passwordHash,
      firstName: 'Anil',
      lastName: 'Shah',
      role: UserRole.BILLING_OFFICER,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.billingOfficer.create({
    data: {
      userId: user.id,
      employeeId: 'BIL001',
      department: 'Billing',
    },
  });

  console.log('✅ Billing officer created');
}

async function createInventoryManager() {
  const passwordHash = await bcrypt.hash('Inventory@123', 12);
  const user = await prisma.user.create({
    data: {
      email: 'inventory@hospital.com',
      passwordHash,
      firstName: 'Deepak',
      lastName: 'Agarwal',
      role: UserRole.INVENTORY_MANAGER,
      status: UserStatus.ACTIVE,
      emailVerified: true,
    },
  });

  await prisma.inventoryManager.create({
    data: {
      userId: user.id,
      employeeId: 'INV001',
    },
  });

  console.log('✅ Inventory manager created');
}

async function createWardsAndBeds() {
  const wards = [
    { name: 'General Ward A', type: WardType.GENERAL, floor: 1, capacity: 20, description: 'General medical ward' },
    { name: 'General Ward B', type: WardType.GENERAL, floor: 1, capacity: 20, description: 'General medical ward' },
    { name: 'Private Ward', type: WardType.PRIVATE, floor: 2, capacity: 10, description: 'Private rooms' },
    { name: 'Semi-Private Ward', type: WardType.SEMI_PRIVATE, floor: 2, capacity: 15, description: 'Semi-private rooms' },
    { name: 'ICU', type: WardType.ICU, floor: 3, capacity: 8, description: 'Intensive Care Unit' },
    { name: 'NICU', type: WardType.NICU, floor: 3, capacity: 6, description: 'Neonatal ICU' },
    { name: 'Maternity Ward', type: WardType.MATERNITY, floor: 4, capacity: 12, description: 'Maternity and delivery' },
    { name: 'Pediatric Ward', type: WardType.PEDIATRIC, floor: 4, capacity: 15, description: 'Pediatric care' },
    { name: 'Emergency Ward', type: WardType.EMERGENCY, floor: 0, capacity: 10, description: 'Emergency observation' },
    { name: 'Isolation Ward', type: WardType.ISOLATION, floor: 5, capacity: 4, description: 'Infectious disease isolation' },
  ];

  for (const ward of wards) {
    const createdWard = await prisma.ward.create({
      data: {
        wardId: `WRD-${ward.name.replace(/\s+/g, '-').toUpperCase()}`,
        name: ward.name,
        type: ward.type,
        floor: ward.floor,
        capacity: ward.capacity,
        description: ward.description,
      },
    });

    // Create beds for each ward
    for (let i = 1; i <= ward.capacity; i++) {
      await prisma.bed.create({
        data: {
          bedId: `BED-${createdWard.wardId}-${String(i).padStart(3, '0')}`,
          wardId: createdWard.id,
          number: String(i).padStart(3, '0'),
          type: ward.type === WardType.ICU ? 'ICU' : ward.type === WardType.PRIVATE ? 'PRIVATE' : 'STANDARD',
          status: BedStatus.AVAILABLE,
        },
      });
    }
  }

  console.log('✅ Wards and beds created');
}

async function createMedications() {
  const medications = [
    { name: 'Paracetamol', genericName: 'Paracetamol', strength: '500mg', form: 'Tablet', manufacturer: 'Cipla', category: 'Analgesic', therapeuticClass: 'Antipyretic', price: 15, atcCode: 'N02BE01', requiresPrescription: false },
    { name: 'Amoxicillin', genericName: 'Amoxicillin', strength: '500mg', form: 'Capsule', manufacturer: 'Sun Pharma', category: 'Antibiotic', therapeuticClass: 'Penicillin', price: 85, atcCode: 'J01CA04', requiresPrescription: true },
    { name: 'Metformin', genericName: 'Metformin', strength: '500mg', form: 'Tablet', manufacturer: 'Dr. Reddy', category: 'Antidiabetic', therapeuticClass: 'Biguanide', price: 45, atcCode: 'A10BA02', requiresPrescription: true },
    { name: 'Amlodipine', genericName: 'Amlodipine', strength: '5mg', form: 'Tablet', manufacturer: 'Lupin', category: 'Antihypertensive', therapeuticClass: 'Calcium Channel Blocker', price: 35, atcCode: 'C08CA01', requiresPrescription: true },
    { name: 'Omeprazole', genericName: 'Omeprazole', strength: '20mg', form: 'Capsule', manufacturer: 'Alkem', category: 'Gastrointestinal', therapeuticClass: 'Proton Pump Inhibitor', price: 55, atcCode: 'A02BC01', requiresPrescription: true },
    { name: 'Azithromycin', genericName: 'Azithromycin', strength: '500mg', form: 'Tablet', manufacturer: 'Zydus', category: 'Antibiotic', therapeuticClass: 'Macrolide', price: 120, atcCode: 'J01FA10', requiresPrescription: true },
    { name: 'Cetirizine', genericName: 'Cetirizine', strength: '10mg', form: 'Tablet', manufacturer: 'Cipla', category: 'Antihistamine', therapeuticClass: 'Second Generation', price: 25, atcCode: 'R06AE07', requiresPrescription: false },
    { name: 'Diclofenac', genericName: 'Diclofenac', strength: '50mg', form: 'Tablet', manufacturer: 'Torrent', category: 'NSAID', therapeuticClass: 'Anti-inflammatory', price: 30, atcCode: 'M01AB05', requiresPrescription: true },
    { name: 'Pantoprazole', genericName: 'Pantoprazole', strength: '40mg', form: 'Tablet', manufacturer: 'Sun Pharma', category: 'Gastrointestinal', therapeuticClass: 'Proton Pump Inhibitor', price: 65, atcCode: 'A02BC02', requiresPrescription: true },
    { name: 'Losartan', genericName: 'Losartan', strength: '50mg', form: 'Tablet', manufacturer: 'Lupin', category: 'Antihypertensive', therapeuticClass: 'ARB', price: 40, atcCode: 'C09CA01', requiresPrescription: true },
  ];

  for (const med of medications) {
    const medication = await prisma.medication.create({
      data: {
        medicationId: `MED-${med.name.toUpperCase().replace(/\s+/g, '-')}`,
        name: med.name,
        genericName: med.genericName,
        strength: med.strength,
        form: med.form,
        manufacturer: med.manufacturer,
        category: med.category,
        therapeuticClass: med.therapeuticClass,
        price: med.price,
        atcCode: med.atcCode,
        requiresPrescription: med.requiresPrescription,
        isActive: true,
      },
    });

    // Create inventory item for each medication
    await prisma.inventoryItem.create({
      data: {
        itemId: `INV-${medication.medicationId}`,
        name: med.name,
        genericName: med.genericName,
        category: InventoryCategory.MEDICATION,
        unit: 'Tablet',
        manufacturer: med.manufacturer,
        unitCost: med.price * 0.6,
        sellingPrice: med.price,
        minimumStock: 100,
        maximumStock: 1000,
        reorderLevel: 200,
        reorderQuantity: 500,
        medicationId: medication.id,
        location: 'Pharmacy',
        binLocation: `PHM-${Math.floor(Math.random() * 100)}`,
      },
    });
  }

  console.log('✅ Medications and inventory created');
}

async function createLabTests() {
  const tests = [
    { name: 'Complete Blood Count', code: 'CBC', category: 'Hematology', price: 300, normalRange: 'WBC: 4.5-11.0 K/µL, RBC: 4.5-5.9 M/µL, Hb: 13.5-17.5 g/dL', unit: 'Various', method: 'Automated', turnaroundTime: 2 },
    { name: 'Blood Glucose Fasting', code: 'GLU-F', category: 'Biochemistry', price: 80, normalRange: '70-100 mg/dL', unit: 'mg/dL', method: 'Enzymatic', turnaroundTime: 1 },
    { name: 'HbA1c', code: 'HBA1C', category: 'Biochemistry', price: 450, normalRange: '<5.7%', unit: '%', method: 'HPLC', turnaroundTime: 4 },
    { name: 'Lipid Profile', code: 'LIPID', category: 'Biochemistry', price: 550, normalRange: 'Total: <200, LDL: <100, HDL: >40, TG: <150 mg/dL', unit: 'mg/dL', method: 'Enzymatic', turnaroundTime: 4 },
    { name: 'Liver Function Test', code: 'LFT', category: 'Biochemistry', price: 400, normalRange: 'AST: 10-40, ALT: 10-40, ALP: 44-147 U/L', unit: 'U/L', method: 'Enzymatic', turnaroundTime: 4 },
    { name: 'Kidney Function Test', code: 'KFT', category: 'Biochemistry', price: 350, normalRange: 'Urea: 15-45, Creatinine: 0.6-1.3 mg/dL', unit: 'mg/dL', method: 'Enzymatic', turnaroundTime: 2 },
    { name: 'Thyroid Profile', code: 'THYROID', category: 'Biochemistry', price: 600, normalRange: 'TSH: 0.4-4.0, T3: 80-200, T4: 4.5-12.0', unit: 'Various', method: 'Chemiluminescence', turnaroundTime: 4 },
    { name: 'Urine Routine', code: 'URINE-R', category: 'Microbiology', price: 120, normalRange: 'Color: Yellow, pH: 4.5-8, Protein: Negative', unit: 'Various', method: 'Dipstick/Microscopy', turnaroundTime: 2 },
    { name: 'Blood Culture', code: 'BLD-CULT', category: 'Microbiology', price: 800, normalRange: 'No growth', unit: 'N/A', method: 'Automated Culture', turnaroundTime: 48 },
    { name: 'Chest X-Ray', code: 'CXR', category: 'Radiology', price: 300, normalRange: 'Clear lung fields', unit: 'N/A', method: 'Digital Radiography', turnaroundTime: 1 },
  ];

  for (const test of tests) {
    await prisma.labTest.create({
      data: {
        testId: `TEST-${test.code}`,
        name: test.name,
        code: test.code,
        category: test.category,
        price: test.price,
        normalRange: test.normalRange,
        unit: test.unit,
        method: test.method,
        turnaroundTime: test.turnaroundTime,
        isActive: true,
      },
    });
  }

  console.log('✅ Lab tests created');
}

async function createImagingModalities() {
  const modalities = [
    { name: 'X-Ray', code: 'XR', description: 'Digital Radiography', price: 300 },
    { name: 'Ultrasound', code: 'USG', description: 'Sonography', price: 800 },
    { name: 'CT Scan', code: 'CT', description: 'Computed Tomography', price: 3000 },
    { name: 'MRI', code: 'MRI', description: 'Magnetic Resonance Imaging', price: 8000 },
    { name: 'Mammography', code: 'MAMMO', description: 'Breast Imaging', price: 1500 },
    { name: 'DEXA Scan', code: 'DEXA', description: 'Bone Density Scan', price: 2000 },
    { name: 'Echocardiogram', code: 'ECHO', description: 'Cardiac Ultrasound', price: 2500 },
    { name: 'Fluoroscopy', code: 'FLUORO', description: 'Real-time X-Ray', price: 1500 },
  ];

  for (const mod of modalities) {
    await prisma.imagingModality.create({
      data: {
        modalityId: `MOD-${mod.code}`,
        name: mod.name,
        code: mod.code,
        description: mod.description,
        price: mod.price,
        isActive: true,
      },
    });
  }

  console.log('✅ Imaging modalities created');
}

async function createInventoryItems() {
  const items = [
    { name: 'Syringe 5ml', category: InventoryCategory.MEDICAL_SUPPLY, unit: 'Piece', unitCost: 2, sellingPrice: 5, minimumStock: 500, reorderLevel: 200 },
    { name: 'IV Cannula 18G', category: InventoryCategory.MEDICAL_SUPPLY, unit: 'Piece', unitCost: 15, sellingPrice: 35, minimumStock: 200, reorderLevel: 100 },
    { name: 'Gloves (Box of 100)', category: InventoryCategory.PPE, unit: 'Box', unitCost: 200, sellingPrice: 350, minimumStock: 50, reorderLevel: 20 },
    { name: 'Face Mask (Box of 50)', category: InventoryCategory.PPE, unit: 'Box', unitCost: 150, sellingPrice: 250, minimumStock: 100, reorderLevel: 30 },
    { name: 'Sanitizer 500ml', category: InventoryCategory.PPE, unit: 'Bottle', unitCost: 80, sellingPrice: 150, minimumStock: 100, reorderLevel: 30 },
    { name: 'Cotton Roll 500g', category: InventoryCategory.CONSUMABLE, unit: 'Roll', unitCost: 40, sellingPrice: 80, minimumStock: 50, reorderLevel: 20 },
    { name: 'Bandage 4 inch', category: InventoryCategory.CONSUMABLE, unit: 'Roll', unitCost: 12, sellingPrice: 25, minimumStock: 200, reorderLevel: 50 },
    { name: 'Surgical Blade #10', category: InventoryCategory.SURGICAL_INSTRUMENT, unit: 'Piece', unitCost: 8, sellingPrice: 20, minimumStock: 100, reorderLevel: 30 },
    { name: 'Suture 3-0 Vicryl', category: InventoryCategory.SURGICAL_INSTRUMENT, unit: 'Piece', unitCost: 45, sellingPrice: 90, minimumStock: 50, reorderLevel: 20 },
    { name: 'ECG Paper Roll', category: InventoryCategory.CONSUMABLE, unit: 'Roll', unitCost: 60, sellingPrice: 120, minimumStock: 20, reorderLevel: 10 },
  ];

  for (const item of items) {
    await prisma.inventoryItem.create({
      data: {
        itemId: `INV-${item.name.toUpperCase().replace(/\s+/g, '-')}`,
        name: item.name,
        category: item.category,
        unit: item.unit,
        unitCost: item.unitCost,
        sellingPrice: item.sellingPrice,
        minimumStock: item.minimumStock,
        maximumStock: item.minimumStock * 5,
        reorderLevel: item.reorderLevel,
        reorderQuantity: item.reorderLevel * 2,
        location: 'Main Store',
        binLocation: `STR-${Math.floor(Math.random() * 50)}`,
        isActive: true,
      },
    });
  }

  console.log('✅ Inventory items created');
}

async function createVendors() {
  const vendors = [
    { name: 'MedSupply India Pvt Ltd', contactPerson: 'Rajesh Agarwal', phone: '+91-9876543210', email: 'orders@medsupply.in', address: '123 Pharma Street', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', gstNumber: '27ABCDE1234F1Z5', paymentTerms: 30 },
    { name: 'Healthcare Distributors', contactPerson: 'Priya Nair', phone: '+91-9876543211', email: 'sales@healthdist.in', address: '456 Medical Road', city: 'Delhi', state: 'Delhi', postalCode: '110001', gstNumber: '07ABCDE1234F1Z5', paymentTerms: 45 },
    { name: 'Surgical Instruments Co', contactPerson: 'Amit Shah', phone: '+91-9876543212', email: 'info@surgico.in', address: '789 Instrument Lane', city: 'Bangalore', state: 'Karnataka', postalCode: '560001', gstNumber: '29ABCDE1234F1Z5', paymentTerms: 30 },
    { name: 'Pharma Logistics Ltd', contactPerson: 'Sunita Reddy', phone: '+91-9876543213', email: 'logistics@pharmalog.in', address: '321 Supply Chain Ave', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600001', gstNumber: '33ABCDE1234F1Z5', paymentTerms: 60 },
  ];

  for (const vendor of vendors) {
    await prisma.vendor.create({
      data: {
        vendorId: `VEN-${vendor.name.toUpperCase().replace(/\s+/g, '-').substring(0, 20)}`,
        name: vendor.name,
        contactPerson: vendor.contactPerson,
        phone: vendor.phone,
        email: vendor.email,
        address: vendor.address,
        city: vendor.city,
        state: vendor.state,
        postalCode: vendor.postalCode,
        gstNumber: vendor.gstNumber,
        paymentTerms: vendor.paymentTerms,
        isActive: true,
      },
    });
  }

  console.log('✅ Vendors created');
}

async function createInsuranceProviders() {
  const providers = [
    { name: 'Star Health Insurance', code: 'STAR', contactPerson: 'Vikram Singh', phone: '+91-9876500001', email: 'claims@starhealth.in', address: 'Star House, Chennai', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600001' },
    { name: 'Max Bupa Health Insurance', code: 'MAXBUPA', contactPerson: 'Anjali Mehta', phone: '+91-9876500002', email: 'provider@maxbupa.com', address: 'Max House, Delhi', city: 'Delhi', state: 'Delhi', postalCode: '110001' },
    { name: 'ICICI Lombard', code: 'ICICI', contactPerson: 'Rohit Sharma', phone: '+91-9876500003', email: 'health@icicilombard.com', address: 'ICICI Towers, Mumbai', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' },
    { name: 'New India Assurance', code: 'NIA', contactPerson: 'Deepak Kumar', phone: '+91-9876500004', email: 'health@newindia.co.in', address: 'New India Building, Mumbai', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001' },
  ];

  for (const provider of providers) {
    await prisma.insuranceProvider.create({
      data: {
        providerId: `INS-${provider.code}`,
        name: provider.name,
        code: provider.code,
        contactPerson: provider.contactPerson,
        phone: provider.phone,
        email: provider.email,
        address: provider.address,
        city: provider.city,
        state: provider.state,
        postalCode: provider.postalCode,
        isActive: true,
      },
    });
  }

  console.log('✅ Insurance providers created');
}

async function createPatients(doctors: any[]) {
  const patientsData = [
    { firstName: 'Rahul', lastName: 'Sharma', gender: Gender.MALE, bloodGroup: BloodGroup.O_POSITIVE, dateOfBirth: '1985-06-15', phone: '+91-9876543210', email: 'rahul.sharma@email.com', address: '123 Main Street', city: 'Mumbai', state: 'Maharashtra', postalCode: '400001', knownAllergies: ['Penicillin'], chronicConditions: ['Hypertension'], emergencyContactName: 'Sita Sharma', emergencyContactPhone: '+91-9876543211', emergencyContactRelation: 'Spouse' },
    { firstName: 'Priya', lastName: 'Patel', gender: Gender.FEMALE, bloodGroup: BloodGroup.A_POSITIVE, dateOfBirth: '1990-03-22', phone: '+91-9876543212', email: 'priya.patel@email.com', address: '456 Park Avenue', city: 'Delhi', state: 'Delhi', postalCode: '110001', knownAllergies: [], chronicConditions: ['Type 2 Diabetes'], emergencyContactName: 'Raj Patel', emergencyContactPhone: '+91-9876543213', emergencyContactRelation: 'Husband' },
    { firstName: 'Amit', lastName: 'Kumar', gender: Gender.MALE, bloodGroup: BloodGroup.B_POSITIVE, dateOfBirth: '1978-11-08', phone: '+91-9876543214', email: 'amit.kumar@email.com', address: '789 Lake Road', city: 'Bangalore', state: 'Karnataka', postalCode: '560001', knownAllergies: ['Sulfa drugs'], chronicConditions: ['Asthma', 'Hyperlipidemia'], emergencyContactName: 'Sunita Kumar', emergencyContactPhone: '+91-9876543215', emergencyContactRelation: 'Wife' },
    { firstName: 'Neha', lastName: 'Singh', gender: Gender.FEMALE, bloodGroup: BloodGroup.AB_POSITIVE, dateOfBirth: '1995-01-30', phone: '+91-9876543216', email: 'neha.singh@email.com', address: '321 Garden Street', city: 'Chennai', state: 'Tamil Nadu', postalCode: '600001', knownAllergies: [], chronicConditions: [], emergencyContactName: 'Vikram Singh', emergencyContactPhone: '+91-9876543217', emergencyContactRelation: 'Father' },
    { firstName: 'Rajesh', lastName: 'Gupta', gender: Gender.MALE, bloodGroup: BloodGroup.O_NEGATIVE, dateOfBirth: '1965-09-12', phone: '+91-9876543218', email: 'rajesh.gupta@email.com', address: '654 Hill View', city: 'Kolkata', state: 'West Bengal', postalCode: '700001', knownAllergies: ['Aspirin'], chronicConditions: ['Coronary Artery Disease', 'Chronic Kidney Disease'], emergencyContactName: 'Meera Gupta', emergencyContactPhone: '+91-9876543219', emergencyContactRelation: 'Wife' },
  ];

  for (let i = 0; i < patientsData.length; i++) {
    const p = patientsData[i];
    const passwordHash = await bcrypt.hash('Patient@123', 12);

    const user = await prisma.user.create({
      data: {
        email: p.email,
        phone: p.phone,
        passwordHash,
        firstName: p.firstName,
        lastName: p.lastName,
        dateOfBirth: new Date(p.dateOfBirth),
        gender: p.gender,
        bloodGroup: p.bloodGroup,
        role: UserRole.PATIENT,
        status: UserStatus.ACTIVE,
        emailVerified: true,
      },
    });

    const patient = await prisma.patient.create({
      data: {
        userId: user.id,
        patientId: `PAT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 8).toUpperCase()}`,
        mrn: `MRN-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`,
        address: p.address,
        city: p.city,
        state: p.state,
        postalCode: p.postalCode,
        knownAllergies: p.knownAllergies,
        chronicConditions: p.chronicConditions,
        emergencyContactName: p.emergencyContactName,
        emergencyContactPhone: p.emergencyContactPhone,
        emergencyContactRelation: p.emergencyContactRelation,
      },
    });

    // Create allergies
    for (const allergen of p.knownAllergies) {
      await prisma.patientAllergy.create({
        data: {
          patientId: patient.id,
          allergen,
          allergenType: 'DRUG',
          severity: 'MODERATE',
          isActive: true,
        },
      });
    }

    // Create sample appointments
    const doctor = doctors[i % doctors.length];
    const appointment = await prisma.appointment.create({
      data: {
        appointmentId: `APT-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`,
        patientId: patient.id,
        doctorId: doctor.id,
        type: 'CONSULTATION',
        status: 'SCHEDULED',
        scheduledAt: new Date(Date.now() + (i + 1) * 24 * 60 * 60 * 1000),
        duration: 30,
        chiefComplaint: 'Regular checkup',
      },
    });

    // Create sample vitals
    await prisma.vitalSign.create({
      data: {
        patientId: patient.id,
        recordedById: (await prisma.nurse.findFirst())!.id,
        temperature: 37.0,
        heartRate: 72 + i * 5,
        respiratoryRate: 16,
        systolicBP: 120 + i * 5,
        diastolicBP: 80 + i * 3,
        oxygenSaturation: 98,
        weight: 65 + i * 5,
        height: 170,
        recordedAt: new Date(),
      },
    });
  }

  console.log('✅ Sample patients created');
}

main()
  .catch((e) => {
    console.error('❌ Seeding failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });