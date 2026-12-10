import { useState } from 'react';
import { useForm } from 'react-hook_form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Switch } from '@/components/ui/switch';
import { SelectField } from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/components/ui/toaster';
import { useAuth } from '@/hooks/useAuth';
import { authApi } from '@/services/api';
import {
  User,
  Bell,
  Shield,
  Palette,
  Database,
  Globe,
  Key,
  Mail,
  Phone,
  Save,
  Loader2,
} from 'lucide-react';
import { cn } from '@/utils/cn';

const profileSchema = z.object({
  firstName: z.string().min(1, 'First name is required'),
  lastName: z.string().min(1, 'Last name is required'),
  middleName: z.string().optional(),
  phone: z.string().min(10, 'Phone number is required').optional(),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  bloodGroup: z.enum(['A_POSITIVE', 'A_NEGATIVE', 'B_POSITIVE', 'B_NEGATIVE', 'AB_POSITIVE', 'AB_NEGATIVE', 'O_POSITIVE', 'O_NEGATIVE']).optional(),
  address: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  country: z.string().optional(),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

const notificationSchema = z.object({
  email: z.boolean(),
  sms: z.boolean(),
  push: z.boolean(),
  inApp: z.boolean(),
  whatsapp: z.boolean(),
  appointmentReminders: z.boolean(),
  appointmentConfirmations: z.boolean(),
  labResults: z.boolean(),
  imagingResults: z.boolean(),
  billingAlerts: z.boolean(),
  medicationReminders: z.boolean(),
  vaccinationReminders: z.boolean(),
  systemAlerts: z.boolean(),
});

const appearanceSchema = z.object({
  theme: z.enum(['light', 'dark', 'system']),
  language: z.string(),
  timezone: z.string(),
  dateFormat: z.string(),
  timeFormat: z.enum(['12h', '24h']),
  compactMode: z.boolean(),
});

const systemSchema = z.object({
  hospitalName: z.string().min(1),
  hospitalAddress: z.string().optional(),
  hospitalPhone: z.string().optional(),
  hospitalEmail: z.string().email().optional(),
  defaultCurrency: z.string(),
  taxRate: z.coerce.number().min(0).max(100),
  appointmentSlotDuration: z.coerce.number().min(5).max(120),
  maxAppointmentsPerSlot: z.coerce.number().min(1).max(10),
  enableTelemedicine: z.boolean(),
  enablePatientPortal: z.boolean(),
  lowStockThresholdDays: z.coerce.number().min(1).max(365),
  autoReorderEnabled: z.boolean(),
});

type ProfileForm = z.infer<typeof profileSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;
type NotificationForm = z.infer<typeof notificationSchema>;
type AppearanceForm = z.infer<typeof appearanceSchema>;
type SystemForm = z.infer<typeof systemSchema>;

export function SettingsPage() {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('profile');
  const [isSaving, setIsSaving] = useState(false);

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      firstName: user?.firstName || '',
      lastName: user?.lastName || '',
      middleName: user?.middleName || '',
      phone: user?.phone || '',
      dateOfBirth: user?.dateOfBirth ? user.dateOfBirth.split('T')[0] : '',
      gender: user?.gender || 'PREFER_NOT_TO_SAY',
      bloodGroup: user?.bloodGroup || 'O_POSITIVE',
      address: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'India',
    },
  });

  const passwordForm = useForm<PasswordForm>({
    resolver: zodResolver(passwordSchema),
  });

  const notificationForm = useForm<NotificationForm>({
    resolver: zodResolver(notificationSchema),
    defaultValues: {
      email: true,
      sms: true,
      push: true,
      inApp: true,
      whatsapp: false,
      appointmentReminders: true,
      appointmentConfirmations: true,
      labResults: true,
      imagingResults: true,
      billingAlerts: true,
      medicationReminders: true,
      vaccinationReminders: true,
      systemAlerts: true,
    },
  });

  const appearanceForm = useForm<AppearanceForm>({
    resolver: zodResolver(appearanceSchema),
    defaultValues: {
      theme: 'system',
      language: 'en',
      timezone: 'Asia/Kolkata',
      dateFormat: 'DD/MM/YYYY',
      timeFormat: '24h',
      compactMode: false,
    },
  });

  const systemForm = useForm<SystemForm>({
    resolver: zodResolver(systemSchema),
    defaultValues: {
      hospitalName: 'Healthcare Platform Hospital',
      hospitalAddress: '123 Healthcare Ave, Medical City',
      hospitalPhone: '+1-555-HEALTH',
      hospitalEmail: 'info@healthcare-platform.com',
      defaultCurrency: 'INR',
      taxRate: 18,
      appointmentSlotDuration: 30,
      maxAppointmentsPerSlot: 1,
      enableTelemedicine: true,
      enablePatientPortal: true,
      lowStockThresholdDays: 30,
      autoReorderEnabled: false,
    },
  });

  const onProfileSubmit = async (data: ProfileForm) => {
    setIsSaving(true);
    try {
      await authApi.updateProfile(data);
      updateUser(data);
      toast({ title: 'Profile updated', variant: 'success' });
    } catch (error: any) {
      toast({ title: 'Update failed', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const onPasswordSubmit = async (data: PasswordForm) => {
    setIsSaving(true);
    try {
      await authApi.changePassword(data.currentPassword, data.newPassword, data.confirmPassword);
      toast({ title: 'Password changed', variant: 'success' });
      passwordForm.reset();
    } catch (error: any) {
      toast({ title: 'Change failed', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const onNotificationSubmit = async (data: NotificationForm) => {
    setIsSaving(true);
    try {
      await authApi.updateNotificationPreferences(data);
      toast({ title: 'Preferences saved', variant: 'success' });
    } catch (error: any) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const onAppearanceSubmit = async (data: AppearanceForm) => {
    setIsSaving(true);
    try {
      localStorage.setItem('appearance', JSON.stringify(data));
      toast({ title: 'Appearance saved', variant: 'success' });
    } catch (error: any) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const onSystemSubmit = async (data: SystemForm) => {
    setIsSaving(true);
    try {
      await authApi.updateSystemSettings(data);
      toast({ title: 'System settings saved', variant: 'success' });
    } catch (error: any) {
      toast({ title: 'Save failed', description: error.message, variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  const tabs = [
    { value: 'profile', label: 'Profile', icon: User },
    { value: 'security', label: 'Security', icon: Shield },
    { value: 'notifications', label: 'Notifications', icon: Bell },
    { value: 'appearance', label: 'Appearance', icon: Palette },
    { value: 'system', label: 'System', icon: Database, adminOnly: true },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">Manage your account and system preferences</p>
        </div>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-5">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2" disabled={tab.adminOnly && user?.role !== 'SUPER_ADMIN' && user?.role !== 'ADMIN'}>
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>Update your personal information</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={profileForm.handleSubmit(onProfileSubmit)} className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="firstName">First Name *</Label>
                    <Input id="firstName" error={profileForm.formState.errors.firstName?.message} {...profileForm.register('firstName')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="lastName">Last Name *</Label>
                    <Input id="lastName" error={profileForm.formState.errors.lastName?.message} {...profileForm.register('lastName')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="middleName">Middle Name</Label>
                    <Input id="middleName" {...profileForm.register('middleName')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="phone">Phone</Label>
                    <Input id="phone" error={profileForm.formState.errors.phone?.message} {...profileForm.register('phone')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="dateOfBirth">Date of Birth</Label>
                    <Input id="dateOfBirth" type="date" {...profileForm.register('dateOfBirth')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="gender">Gender</Label>
                    <SelectField
                      id="gender"
                      options={[
                        { value: 'MALE', label: 'Male' },
                        { value: 'FEMALE', label: 'Female' },
                        { value: 'OTHER', label: 'Other' },
                        { value: 'PREFER_NOT_TO_SAY', label: 'Prefer not to say' },
                      ]}
                      {...profileForm.register('gender')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="bloodGroup">Blood Group</Label>
                    <SelectField
                      id="bloodGroup"
                      options={[
                        { value: '', label: 'Select' },
                        { value: 'A_POSITIVE', label: 'A+' },
                        { value: 'A_NEGATIVE', label: 'A-' },
                        { value: 'B_POSITIVE', label: 'B+' },
                        { value: 'B_NEGATIVE', label: 'B-' },
                        { value: 'AB_POSITIVE', label: 'AB+' },
                        { value: 'AB_NEGATIVE', label: 'AB-' },
                        { value: 'O_POSITIVE', label: 'O+' },
                        { value: 'O_NEGATIVE', label: 'O-' },
                      ]}
                      {...profileForm.register('bloodGroup')}
                    />
                  </div>
                </div>
                <Separator />
                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Input id="address" {...profileForm.register('address')} />
                </div>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2">
                    <Label htmlFor="city">City</Label>
                    <Input id="city" {...profileForm.register('city')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="state">State</Label>
                    <Input id="state" {...profileForm.register('state')} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="postalCode">Postal Code</Label>
                    <Input id="postalCode" {...profileForm.register('postalCode')} />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="country">Country</Label>
                  <Input id="country" {...profileForm.register('country')} />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={isSaving}>
                    <Save className="mr-2 h-4 w-4" />
                    Save Changes
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security">
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
              <CardDescription>Update your password to keep your account secure</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={passwordForm.handleSubmit(onPasswordSubmit)} className="space-y-4 max-w-md">
                <div className="space-y-2">
                  <Label htmlFor="currentPassword">Current Password *</Label>
                  <Input id="currentPassword" type="password" error={passwordForm.formState.errors.currentPassword?.message} {...passwordForm.register('currentPassword')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="newPassword">New Password *</Label>
                  <Input id="newPassword" type="password" error={passwordForm.formState.errors.newPassword?.message} {...passwordForm.register('newPassword')} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirmPassword">Confirm New Password *</Label>
                  <Input id="confirmPassword" type="password" error={passwordForm.formState.errors.confirmPassword?.message} {...passwordForm.register('confirmPassword')} />
                </div>
                <Button type="submit" loading={isSaving}>
                  <Key className="mr-2 h-4 w-4" />
                  Change Password
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Two-Factor Authentication</CardTitle>
              <CardDescription>Add an extra layer of security to your account</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">Authenticator App</p>
                  <p className="text-sm text-muted-foreground">Use Google Authenticator, Authy, or similar</p>
                </div>
                <Button variant="outline">Set Up 2FA</Button>
              </div>
            </CardContent>
          </Card>

          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Active Sessions</CardTitle>
              <CardDescription>Manage your active login sessions</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">Session management coming soon...</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
              <CardDescription>Choose how you want to be notified</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={notificationForm.handleSubmit(onNotificationSubmit)} className="space-y-6">
                <div>
                  <h4 className="font-medium mb-4">Channels</h4>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-5">
                    <label className="flex items-center gap-2">
                      <Switch checked={notificationForm.watch('email')} onCheckedChange={(checked) => notificationForm.setValue('email', checked)} />
                      <span>Email</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Switch checked={notificationForm.watch('sms')} onCheckedChange={(checked) => notificationForm.setValue('sms', checked)} />
                      <span>SMS</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Switch checked={notificationForm.watch('push')} onCheckedChange={(checked) => notificationForm.setValue('push', checked)} />
                      <span>Push</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Switch checked={notificationForm.watch('inApp')} onCheckedChange={(checked) => notificationForm.setValue('inApp', checked)} />
                      <span>In-App</span>
                    </label>
                    <label className="flex items-center gap-2">
                      <Switch checked={notificationForm.watch('whatsapp')} onCheckedChange={(checked) => notificationForm.setValue('whatsapp', checked)} />
                      <span>WhatsApp</span>
                    </label>
                  </div>
                </div>
                <Separator />
                <div>
                  <h4 className="font-medium mb-4">Types</h4>
                  <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                    {[
                      { key: 'appointmentReminders', label: 'Appointment Reminders' },
                      { key: 'appointmentConfirmations', label: 'Appointment Confirmations' },
                      { key: 'labResults', label: 'Lab Results' },
                      { key: 'imagingResults', label: 'Imaging Results' },
                      { key: 'billingAlerts', label: 'Billing Alerts' },
                      { key: 'medicationReminders', label: 'Medication Reminders' },
                      { key: 'vaccinationReminders', label: 'Vaccination Reminders' },
                      { key: 'systemAlerts', label: 'System Alerts' },
                    ].map(({ key, label }) => (
                      <label key={key} className="flex items-center gap-2">
                        <Switch checked={notificationForm.watch(key)} onCheckedChange={(checked) => notificationForm.setValue(key, checked)} />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={isSaving}>
                    <Save className="mr-2 h-4 w-4" />
                    Save Preferences
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="appearance">
          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>Customize how the application looks</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={appearanceForm.handleSubmit(onAppearanceSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="theme">Theme</Label>
                  <SelectField
                    id="theme"
                    options={[
                      { value: 'light', label: 'Light' },
                      { value: 'dark', label: 'Dark' },
                      { value: 'system', label: 'System' },
                    ]}
                    {...appearanceForm.register('theme')}
                  />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="language">Language</Label>
                    <SelectField
                      id="language"
                      options={[
                        { value: 'en', label: 'English' },
                        { value: 'hi', label: 'Hindi' },
                        { value: 'ta', label: 'Tamil' },
                        { value: 'te', label: 'Telugu' },
                        { value: 'mr', label: 'Marathi' },
                      ]}
                      {...appearanceForm.register('language')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timezone">Timezone</Label>
                    <SelectField
                      id="timezone"
                      options={[
                        { value: 'Asia/Kolkata', label: 'India (IST)' },
                        { value: 'UTC', label: 'UTC' },
                        { value: 'America/New_York', label: 'Eastern Time' },
                        { value: 'America/Los_Angeles', label: 'Pacific Time' },
                      ]}
                      {...appearanceForm.register('timezone')}
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="dateFormat">Date Format</Label>
                    <SelectField
                      id="dateFormat"
                      options={[
                        { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
                        { value: 'MM/DD/YYYY', label: 'MM/DD/YYYY' },
                        { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
                      ]}
                      {...appearanceForm.register('dateFormat')}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="timeFormat">Time Format</Label>
                    <SelectField
                      id="timeFormat"
                      options={[
                        { value: '12h', label: '12 Hour' },
                        { value: '24h', label: '24 Hour' },
                      ]}
                      {...appearanceForm.register('timeFormat')}
                    />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Switch checked={appearanceForm.watch('compactMode')} onCheckedChange={(checked) => appearanceForm.setValue('compactMode', checked)} />
                  <span>Compact Mode</span>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={isSaving}>
                    <Save className="mr-2 h-4 w-4" />
                    Save Appearance
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system">
          <Card>
            <CardHeader>
              <CardTitle>System Settings</CardTitle>
              <CardDescription>Configure hospital-wide settings (Admin only)</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={systemForm.handleSubmit(onSystemSubmit)} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="hospitalName">Hospital Name *</Label>
                  <Input id="hospitalName" error={systemForm.formState.errors.hospitalName?.message} {...systemForm.register('hospitalName')} />
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2"><Label htmlFor="hospitalAddress">Address</Label><Input id="hospitalAddress" {...systemForm.register('hospitalAddress')} /></div>
                  <div className="space-y-2"><Label htmlFor="hospitalPhone">Phone</Label><Input id="hospitalPhone" {...systemForm.register('hospitalPhone')} /></div>
                  <div className="space-y-2"><Label htmlFor="hospitalEmail">Email</Label><Input id="hospitalEmail" type="email" {...systemForm.register('hospitalEmail')} /></div>
                </div>
                <Separator />
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-2"><Label htmlFor="defaultCurrency">Default Currency</Label><SelectField id="defaultCurrency" options={[{value:'INR',label:'INR'},{value:'USD',label:'USD'},{value:'EUR',label:'EUR'}]} {...systemForm.register('defaultCurrency')} /></div>
                  <div className="space-y-2"><Label htmlFor="taxRate">Tax Rate (%)</Label><Input id="taxRate" type="number" min="0" max="100" {...systemForm.register('taxRate', { valueAsNumber: true })} /></div>
                  <div className="space-y-2"><Label htmlFor="appointmentSlotDuration">Slot Duration (min)</Label><Input id="appointmentSlotDuration" type="number" min="5" max="120" {...systemForm.register('appointmentSlotDuration', { valueAsNumber: true })} /></div>
                  <div className="space-y-2"><Label htmlFor="maxAppointmentsPerSlot">Max Per Slot</Label><Input id="maxAppointmentsPerSlot" type="number" min="1" max="10" {...systemForm.register('maxAppointmentsPerSlot', { valueAsNumber: true })} /></div>
                  <div className="space-y-2"><Label htmlFor="lowStockThresholdDays">Low Stock Threshold (days)</Label><Input id="lowStockThresholdDays" type="number" min="1" max="365" {...systemForm.register('lowStockThresholdDays', { valueAsNumber: true })} /></div>
                </div>
                <Separator />
                <div className="flex flex-wrap gap-4">
                  <label className="flex items-center gap-2"><Switch checked={systemForm.watch('enableTelemedicine')} onCheckedChange={(checked) => systemForm.setValue('enableTelemedicine', checked)} /><span>Enable Telemedicine</span></label>
                  <label className="flex items-center gap-2"><Switch checked={systemForm.watch('enablePatientPortal')} onCheckedChange={(checked) => systemForm.setValue('enablePatientPortal', checked)} /><span>Enable Patient Portal</span></label>
                  <label className="flex items-center gap-2"><Switch checked={systemForm.watch('autoReorderEnabled')} onCheckedChange={(checked) => systemForm.setValue('autoReorderEnabled', checked)} /><span>Auto Reorder</span></label>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={isSaving}>
                    <Save className="mr-2 h-4 w-4" />
                    Save System Settings
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle, DollarSign, FileText, Download, Users, Bed, AlertTriangle, Calendar, Pill, FlaskConical, Scan, TrendingUp, ArrowDownRight, ArrowUpRight, Bed, Save, Key, Mail, Phone, Globe, Database, Shield, Bell, Palette, Loader2 } from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';