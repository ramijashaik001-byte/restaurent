import { useState } from 'react';
import { useForm } from 'react-hook_form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, UserAvatar } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Separator } from '@/components/ui/separator';
import { toast } from '@/components/ui/toaster';
import { useAuth } from '@/hooks/useAuth';
import { authApi } from '@/services/api';
import {
  User,
  Mail,
  Phone,
  Calendar,
  MapPin,
  Droplet,
  Shield,
  Heart,
  Stethoscope,
  Pill,
  FlaskConical,
  Scan,
  CreditCard,
  FileText,
  Settings,
  Edit,
  Camera,
  Loader2,
  Save,
} from 'lucide-react';
import { formatDate, calculateAge, getInitials, cn } from '@/utils/cn';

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
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  emergencyContactRelation: z.string().optional(),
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

type ProfileForm = z.infer<typeof profileSchema>;
type PasswordForm = z.infer<typeof passwordSchema>;
type NotificationForm = z.infer<typeof notificationSchema>;

export function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [isSaving, setIsSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);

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
      emergencyContactName: '',
      emergencyContactPhone: '',
      emergencyContactRelation: '',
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

  const handleAvatarUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast({ title: 'Invalid file', description: 'Please select an image file', variant: 'destructive' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      toast({ title: 'File too large', description: 'Maximum size is 5MB', variant: 'destructive' });
      return;
    }

    setAvatarUploading(true);
    try {
      // Upload avatar
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch('/api/users/avatar', {
        method: 'POST',
        body: formData,
        headers: {
          Authorization: `Bearer ${localStorage.getItem('accessToken')}`,
        },
      });

      if (!response.ok) throw new Error('Upload failed');

      const data = await response.json();
      if (data.success && data.data.avatarUrl) {
        updateUser({ ...user!, avatarUrl: data.data.avatarUrl });
        toast({ title: 'Avatar updated', variant: 'success' });
      }
    } catch (error: any) {
      toast({ title: 'Upload failed', description: error.message, variant: 'destructive' });
    } finally {
      setAvatarUploading(false);
    }
  };

  const tabs = [
    { value: 'overview', label: 'Overview', icon: User },
    { value: 'profile', label: 'Edit Profile', icon: Edit },
    { value: 'security', label: 'Security', icon: Shield },
    { value: 'notifications', label: 'Notifications', icon: Bell },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">My Profile</h1>
          <p className="text-muted-foreground">Manage your account settings and preferences</p>
        </div>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-6">
        <TabsList className="grid w-full grid-cols-4">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-1">
              <CardContent className="p-6 text-center">
                <div className="relative mx-auto mb-4">
                  <UserAvatar
                    firstName={user?.firstName}
                    lastName={user?.lastName}
                    imageUrl={user?.avatarUrl}
                    size="xl"
                  />
                  <label className="absolute bottom-0 right-0 cursor-pointer">
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="sr-only"
                    />
                    <div className={cn('h-8 w-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground cursor-pointer', avatarUploading && 'opacity-50')}>
                      {avatarUploading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Camera className="h-4 w-4" />
                      )}
                    </div>
                  </label>
                </div>
                <h2 className="text-xl font-bold">{user?.firstName} {user?.lastName}</p>
                <p className="text-muted-foreground">{user?.email}</p>
                <p className="text-muted-foreground capitalize">{user?.role?.toLowerCase().replace('_', ' ')}</p>

                <Separator className="my-4" />

                <div className="space-y-3 text-left">
                  <div className="flex items-center gap-3 text-sm">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <span>{user?.email}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <span>{user?.phone || 'Not set'}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Calendar className="h-4 w-4 text-muted-foreground" />
                    <span>Joined {formatDate(user?.createdAt || '')}</span>
                  </div>
                  <div className="flex items-center gap-3 text-sm">
                    <Shield className="h-4 w-4 text-muted-foreground" />
                    <Badge variant="outline">{user?.role}</Badge>
                  </div>
                  {user?.dateOfBirth && (
                    <div className="flex items-center gap-3 text-sm">
                      <Heart className="h-4 w-4 text-muted-foreground" />
                      <span>Age: {calculateAge(user.dateOfBirth)}</span>
                    </div>
                  )}
                  {user?.gender && (
                    <div className="flex items-center gap-3 text-sm">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span>{user.gender}</span>
                    </div>
                  )}
                  {user?.bloodGroup && (
                    <div className="flex items-center gap-3 text-sm">
                      <Droplet className="h-4 w-4 text-muted-foreground" />
                      <Badge variant="secondary">{user.bloodGroup.replace('_', '+')}</Badge>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Account Activity</CardTitle>
                <CardDescription>Recent login and account activity</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <h4 className="font-medium">Recent Logins</h4>
                  <div className="space-y-3">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-primary font-medium">
                          <Shield className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-medium">Current Session</p>
                          <p className="text-sm text-muted-foreground">Active now</p>
                        </div>
                      </div>
                      <Badge variant="success">Active</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium">
                          <Shield className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-medium">Previous Session</p>
                          <p className="text-sm text-muted-foreground">2 hours ago • Chrome on Windows</p>
                        </div>
                      </div>
                      <Badge variant="secondary">Ended</Badge>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-muted flex items-center justify-center text-muted-foreground font-medium">
                          <Shield className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="font-medium">Previous Session</p>
                          <p className="text-sm text-muted-foreground">1 day ago • Mobile App</p>
                        </div>
                      </div>
                      <Badge variant="secondary">Ended</Badge>
                    </div>
                  </div>

                  <Separator className="my-4" />

                  <h4 className="font-medium">Account Information</h4>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm text-muted-foreground">User ID</p>
                      <p className="font-mono text-sm">{user?.id}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm text-muted-foreground">Role</p>
                      <p className="font-medium capitalize">{user?.role?.toLowerCase().replace('_', ' ')}</p>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm text-muted-foreground">Status</p>
                      <Badge variant={user?.status === 'ACTIVE' ? 'success' : 'secondary'}>
                        {user?.status}
                      </Badge>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm text-muted-foreground">Email Verified</p>
                      <Badge variant={user?.emailVerified ? 'success' : 'warning'}>
                        {user?.emailVerified ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm text-muted-foreground">Phone Verified</p>
                      <Badge variant={user?.phoneVerified ? 'success' : 'warning'}>
                        {user?.phoneVerified ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                    <div className="p-3 rounded-lg bg-muted/50">
                      <p className="text-sm text-muted-foreground">MFA Enabled</p>
                      <Badge variant={user?.mfaEnabled ? 'success' : 'secondary'}>
                        {user?.mfaEnabled ? 'Yes' : 'No'}
                      </Badge>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>Update your profile details</CardDescription>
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
                <Separator />
                <div>
                  <h4 className="font-medium mb-4">Emergency Contact</h4>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div className="space-y-2">
                      <Label htmlFor="emergencyContactName">Name</Label>
                      <Input id="emergencyContactName" {...profileForm.register('emergencyContactName')} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="emergencyContactPhone">Phone</Label>
                      <Input id="emergencyContactPhone" {...profileForm.register('emergencyContactPhone')} />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="emergencyContactRelation">Relation</Label>
                      <Input id="emergencyContactRelation" {...profileForm.register('emergencyContactRelation')} />
                    </div>
                  </div>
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
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle, DollarSign, FileText, Download, Users, Bed, AlertTriangle, Calendar, Pill, FlaskConical, Scan, TrendingUp, ArrowDownRight, ArrowUpRight, Bed, Save, Key, Mail, Phone, Globe, Database, Shield, Bell, Palette, Loader2, Camera, Heart, MapPin, Droplet } from 'lucide-react';
import { Switch } from '@/components/ui/switch';