import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Avatar, UserAvatar } from '@/components/ui/avatar';
import { LoadingSpinner, Skeleton } from '@/components/ui/loading-spinner';
import { DataTable, Column } from '@/components/ui/table';
import { patientApi } from '@/services/api';
import { formatDate, formatDateTime, calculateAge, getInitials, cn } from '@/utils/cn';
import {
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
  Plus,
  Edit,
  ArrowLeft,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

const tabs = [
  { value: 'overview', label: 'Overview', icon: FileText },
  { value: 'appointments', label: 'Appointments', icon: Calendar },
  { value: 'admissions', label: 'Admissions', icon: Heart },
  { value: 'prescriptions', label: 'Prescriptions', icon: Pill },
  { value: 'lab', label: 'Lab Results', icon: FlaskConical },
  { value: 'imaging', label: 'Imaging', icon: Scan },
  { value: 'billing', label: 'Billing', icon: CreditCard },
  { value: 'notes', label: 'Clinical Notes', icon: Stethoscope },
];

export function PatientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: patient, isLoading, error } = useQuery({
    queryKey: ['patient', id],
    queryFn: () => patientApi.get(id!),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <Skeleton className="h-8 w-48" />
        </div>
        <div className="grid gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-6"><Skeleton className="h-8 w-24" /></CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  if (error || !patient) {
    return (
      <div className="text-center py-12">
        <h2 className="text-xl font-semibold">Patient not found</h2>
        <Button variant="outline" onClick={() => navigate(-1)} className="mt-4">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Go Back
        </Button>
      </div>
    );
  }

  const p = patient.data.patient;
  const u = p.user;

  const appointmentColumns: Column<any>[] = [
    { key: 'date', header: 'Date', render: (row) => formatDateTime(row.scheduledAt) },
    { key: 'doctor', header: 'Doctor', render: (row) => `Dr. ${row.doctor?.user?.firstName} ${row.doctor?.user?.lastName}` },
    { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type}</Badge> },
    { key: 'status', header: 'Status', render: (row) => {
      const colors: Record<string, any> = {
        SCHEDULED: 'default', CONFIRMED: 'info', CHECKED_IN: 'warning',
        IN_PROGRESS: 'info', COMPLETED: 'success', CANCELLED: 'destructive',
        NO_SHOW: 'destructive', RESCHEDULED: 'warning',
      };
      return <Badge variant={colors[row.status] || 'default'}>{row.status}</Badge>;
    }},
  ];

  const prescriptionColumns: Column<any>[] = [
    { key: 'date', header: 'Date', render: (row) => formatDate(row.createdAt) },
    { key: 'doctor', header: 'Doctor', render: (row) => `Dr. ${row.doctor?.user?.firstName} ${row.doctor?.user?.lastName}` },
    { key: 'medications', header: 'Medications', render: (row) => row.medications?.map((m: any) => m.medication?.name).join(', ') || '-' },
    { key: 'status', header: 'Status', render: (row) => <Badge variant="outline">{row.status}</Badge> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="outline" size="icon" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-3xl font-bold tracking-tight">
              {u?.firstName} {u?.lastName}
            </h1>
            <p className="text-muted-foreground">{p.patientId} • {p.mrn}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link to={`/patients/${id}/edit`}>
              <Edit className="mr-2 h-4 w-4" />
              Edit
            </Link>
          </Button>
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            New Appointment
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <UserAvatar
                firstName={u?.firstName}
                lastName={u?.lastName}
                imageUrl={u?.avatarUrl}
                size="xl"
              />
              <div>
                <p className="text-2xl font-bold">{calculateAge(u?.dateOfBirth || '')} years old</p>
                <p className="text-muted-foreground">{u?.gender} • {u?.bloodGroup?.replace('_', '+') || 'Unknown'}</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-muted-foreground">
                <Mail className="h-4 w-4" /> {u?.email}
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Phone className="h-4 w-4" /> {u?.phone}
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <Calendar className="h-4 w-4" /> Born {formatDate(u?.dateOfBirth || '')}
              </div>
              <div className="flex items-center gap-2 text-muted-foreground">
                <MapPin className="h-4 w-4" /> {p.address}, {p.city}, {p.state} {p.postalCode}
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-2">
              <p className="text-sm font-medium">Emergency Contact</p>
              <p>{p.emergencyContactName}</p>
              <p className="text-muted-foreground">{p.emergencyContactPhone}</p>
              <p className="text-xs text-muted-foreground">{p.emergencyContactRelation}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="space-y-2">
              <p className="text-sm font-medium">Allergies</p>
              {p.allergies?.length ? (
                <div className="flex flex-wrap gap-1">
                  {p.allergies.map((a: any) => (
                    <Badge key={a.id} variant={a.severity === 'LIFE_THREATENING' ? 'destructive' : 'default'}>
                      {a.allergen}
                    </Badge>
                  ))}
                </div>
              ) : (
                <p className="text-muted-foreground">No known allergies</p>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="space-y-4">
        <TabsList className="grid w-full grid-cols-4 md:grid-cols-8">
          {tabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Droplet className="h-4 w-4" /> Chronic Conditions
                </CardTitle>
              </CardHeader>
              <CardContent>
                {p.chronicConditions?.length ? (
                  <ul className="space-y-1">
                    {p.chronicConditions.map((c: string, i: number) => (
                      <li key={i} className="text-sm text-muted-foreground">• {c}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">None recorded</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Pill className="h-4 w-4" /> Current Medications
                </CardTitle>
              </CardHeader>
              <CardContent>
                {p.currentMedications?.length ? (
                  <ul className="space-y-1">
                    {p.currentMedications.map((m: string, i: number) => (
                      <li key={i} className="text-sm text-muted-foreground">• {m}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">None recorded</p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-4 w-4" /> Immunizations
                </CardTitle>
              </CardHeader>
              <CardContent>
                {p.immunizations?.length ? (
                  <ul className="space-y-1">
                    {p.immunizations.map((imm: any) => (
                      <li key={imm.id} className="text-sm text-muted-foreground">
                        {imm.vaccineName} - {formatDate(imm.administeredDate)}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">No immunizations recorded</p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="appointments">
          <DataTable
            columns={appointmentColumns}
            data={p.appointments || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No appointments found"
          />
        </TabsContent>

        <TabsContent value="admissions">
          <DataTable
            columns={[
              { key: 'date', header: 'Admitted', render: (row) => formatDateTime(row.admittedAt) },
              { key: 'discharge', header: 'Discharged', render: (row) => row.dischargedAt ? formatDateTime(row.dischargedAt) : 'Current' },
              { key: 'ward', header: 'Ward', render: (row) => row.ward?.name || '-' },
              { key: 'bed', header: 'Bed', render: (row) => row.bed?.number || '-' },
              { key: 'doctor', header: 'Doctor', render: (row) => `Dr. ${row.doctor?.user?.firstName} ${row.doctor?.user?.lastName}` },
              { key: 'status', header: 'Status', render: (row) => <Badge variant="outline">{row.status}</Badge> },
            ]}
            data={p.admissions || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No admissions found"
          />
        </TabsContent>

        <TabsContent value="prescriptions">
          <DataTable
            columns={prescriptionColumns}
            data={p.prescriptions || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No prescriptions found"
          />
        </TabsContent>

        <TabsContent value="lab">
          <DataTable
            columns={[
              { key: 'date', header: 'Ordered', render: (row) => formatDateTime(row.orderedAt) },
              { key: 'test', header: 'Test', render: (row) => row.test?.name || '-' },
              { key: 'status', header: 'Status', render: (row) => <Badge variant="outline">{row.status}</Badge> },
              { key: 'result', header: 'Result', render: (row) => row.results?.[0]?.value || 'Pending' },
            ]}
            data={p.labOrders || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No lab orders found"
          />
        </TabsContent>

        <TabsContent value="imaging">
          <DataTable
            columns={[
              { key: 'date', header: 'Ordered', render: (row) => formatDateTime(row.orderedAt) },
              { key: 'modality', header: 'Modality', render: (row) => row.modality?.name || '-' },
              { key: 'bodyPart', header: 'Body Part', render: (row) => row.bodyPart },
              { key: 'status', header: 'Status', render: (row) => <Badge variant="outline">{row.status}</Badge> },
            ]}
            data={p.imagingOrders || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No imaging orders found"
          />
        </TabsContent>

        <TabsContent value="billing">
          <DataTable
            columns={[
              { key: 'date', header: 'Date', render: (row) => formatDate(row.generatedAt) },
              { key: 'billId', header: 'Bill #', render: (row) => row.billId },
              { key: 'amount', header: 'Amount', render: (row) => row.totalAmount },
              { key: 'paid', header: 'Paid', render: (row) => row.paidAmount },
              { key: 'balance', header: 'Balance', render: (row) => row.balanceAmount },
              { key: 'status', header: 'Status', render: (row) => <Badge variant="outline">{row.status}</Badge> },
            ]}
            data={p.bills || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No bills found"
          />
        </TabsContent>

        <TabsContent value="notes">
          <div className="space-y-4">
            {p.patientNotes?.length ? (
              p.patientNotes.map((note: any) => (
                <Card key={note.id}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1">
                        <p className="font-medium">{note.title}</p>
                        <p className="text-sm text-muted-foreground">{note.content}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          By Dr. {note.author?.user?.firstName} {note.author?.user?.lastName} • {formatDateTime(note.createdAt)}
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))
            ) : (
              <p className="text-center text-muted-foreground py-8">No clinical notes found</p>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}