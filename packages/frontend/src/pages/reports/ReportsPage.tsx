import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SelectField } from '@/components/ui/select';
import { LoadingSpinner, Skeleton } from '@/components/ui/loading-spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { reportApi } from '@/services/api';
import { toast } from '@/components/ui/toaster';
import {
  Download,
  BarChart3,
  Users,
  DollarSign,
  Stethoscope,
  Pill,
  FlaskConical,
  Scan,
  Bed,
  Calendar,
  FileText,
  TrendingUp,
  ArrowDownRight,
  ArrowUpRight,
} from 'lucide-react';
import { formatDate, formatCurrency, cn } from '@/utils/cn';

const reportTabs = [
  { value: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { value: 'appointments', label: 'Appointments', icon: Calendar },
  { value: 'revenue', label: 'Revenue', icon: DollarSign },
  { value: 'patients', label: 'Patients', icon: Users },
  { value: 'inventory', label: 'Inventory', icon: Pill },
  { value: 'laboratory', label: 'Laboratory', icon: FlaskConical },
  { value: 'imaging', label: 'Imaging', icon: Scan },
  { value: 'bed-occupancy', label: 'Bed Occupancy', icon: Bed },
];

const dateRangeOptions = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
  { value: 'year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];

export function ReportsPage() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [dateRange, setDateRange] = useState('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const { data: dashboardStats } = useQuery({
    queryKey: ['dashboard-stats'],
    queryFn: () => reportApi.getDashboardStats(),
  });

  const { data: appointmentReport } = useQuery({
    queryKey: ['appointment-report', dateRange, customStart, customEnd],
    queryFn: () => reportApi.getAppointmentReport({ dateRange, startDate: customStart, endDate: customEnd }),
    enabled: activeTab === 'appointments',
  });

  const { data: revenueReport } = useQuery({
    queryKey: ['revenue-report', dateRange, customStart, customEnd],
    queryFn: () => reportApi.getRevenueReport({ dateRange, startDate: customStart, endDate: customEnd }),
    enabled: activeTab === 'revenue',
  });

  const { data: patientReport } = useQuery({
    queryKey: ['patient-report', dateRange, customStart, customEnd],
    queryFn: () => reportApi.getPatientReport({ dateRange, startDate: customStart, endDate: customEnd }),
    enabled: activeTab === 'patients',
  });

  const { data: inventoryReport } = useQuery({
    queryKey: ['inventory-report', dateRange, customStart, customEnd],
    queryFn: () => reportApi.getInventoryReport({ dateRange, startDate: customStart, endDate: customEnd }),
    enabled: activeTab === 'inventory',
  });

  const { data: labReport } = useQuery({
    queryKey: ['lab-report', dateRange, customStart, customEnd],
    queryFn: () => reportApi.getLaboratoryReport?.({ dateRange, startDate: customStart, endDate: customEnd }) || Promise.resolve({ data: {} }),
    enabled: activeTab === 'laboratory',
  });

  const { data: imagingReport } = useQuery({
    queryKey: ['imaging-report', dateRange, customStart, customEnd],
    queryFn: () => reportApi.getImagingReport?.({ dateRange, startDate: customStart, endDate: customEnd }) || Promise.resolve({ data: {} }),
    enabled: activeTab === 'imaging',
  });

  const { data: bedOccupancyReport } = useQuery({
    queryKey: ['bed-occupancy-report'],
    queryFn: () => reportApi.getBedOccupancy?.() || Promise.resolve({ data: { wards: [], summary: {} } }),
    enabled: activeTab === 'bed-occupancy',
  });

  const handleExport = async (type: string) => {
    try {
      await reportApi.exportReport(type, { dateRange, startDate: customStart, endDate: customEnd });
      toast({ title: 'Export started', description: 'Your report is being generated', variant: 'success' });
    } catch (error: any) {
      toast({ title: 'Export failed', description: error.message, variant: 'destructive' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Reports & Analytics</h1>
          <p className="text-muted-foreground">View and export comprehensive hospital reports</p>
        </div>
        <div className="flex items-center gap-4">
          <SelectField
            options={dateRangeOptions}
            value={dateRange}
            onChange={setDateRange}
            placeholder="Date Range"
            className="w-full sm:w-40"
          />
          {dateRange === 'custom' && (
            <div className="flex gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="w-36 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
              <span className="flex items-center text-muted-foreground">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="w-36 rounded-md border border-input bg-background px-3 py-2 text-sm"
              />
            </div>
          )}
          <Button variant="outline" onClick={() => handleExport(activeTab)} disabled={activeTab === 'dashboard'}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-4 md:grid-cols-8">
          {reportTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="dashboard">
          <div className="space-y-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Total Patients</p><p className="text-3xl font-bold">{dashboardStats?.data?.totalPatients || 0}</p></div><div className="h-14 w-14 rounded-lg bg-blue-100 flex items-center justify-center"><Users className="h-7 w-7 text-blue-600" /></div></div></CardContent></Card>
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Today's Appointments</p><p className="text-3xl font-bold">{dashboardStats?.data?.todayAppointments || 0}</p></div><div className="h-14 w-14 rounded-lg bg-green-100 flex items-center justify-center"><Calendar className="h-7 w-7 text-green-600" /></div></div></CardContent></Card>
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Admitted Patients</p><p className="text-3xl font-bold">{dashboardStats?.data?.admittedPatients || 0}</p></div><div className="h-14 w-14 rounded-lg bg-orange-100 flex items-center justify-center"><Bed className="h-7 w-7 text-orange-600" /></div></div></CardContent></Card>
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Revenue This Month</p><p className="text-3xl font-bold">{formatCurrency(dashboardStats?.data?.monthlyRevenue || 0)}</p></div><div className="h-14 w-14 rounded-lg bg-purple-100 flex items-center justify-center"><DollarSign className="h-7 w-7 text-purple-600" /></div></div></CardContent></Card>
            </div>

            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Pending Bills</p><p className="text-3xl font-bold text-yellow-600">{dashboardStats?.data?.pendingBills || 0}</p></div><div className="h-14 w-14 rounded-lg bg-yellow-100 flex items-center justify-center"><AlertTriangle className="h-7 w-7 text-yellow-600" /></div></div></CardContent></Card>
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Overdue Bills</p><p className="text-3xl font-bold text-red-600">{dashboardStats?.data?.overdueBills || 0}</p></div><div className="h-14 w-14 rounded-lg bg-red-100 flex items-center justify-center"><AlertCircle className="h-7 w-7 text-red-600" /></div></div></CardContent></Card>
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Low Stock Items</p><p className="text-3xl font-bold text-yellow-600">{dashboardStats?.data?.lowStockItems || 0}</p></div><div className="h-14 w-14 rounded-lg bg-yellow-100 flex items-center justify-center"><AlertTriangle className="h-7 w-7 text-yellow-600" /></div></div></CardContent></Card>
              <Card><CardContent className="p-6"><div className="flex items-center justify-between"><div><p className="text-sm text-muted-foreground">Expiring Items</p><p className="text-3xl font-bold text-red-600">{dashboardStats?.data?.expiringItems || 0}</p></div><div className="h-14 w-14 rounded-lg bg-red-100 flex items-center justify-center"><AlertCircle className="h-7 w-7 text-red-600" /></div></div></CardContent></Card>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="appointments">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Appointments Overview</CardTitle></CardHeader><CardContent>
              {appointmentReport?.data?.appointments ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total</p><p className="text-2xl font-bold">{appointmentReport.data.stats?.total || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Completed</p><p className="text-2xl font-bold text-green-600">{appointmentReport.data.stats?.byStatus?.COMPLETED || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Cancelled</p><p className="text-2xl font-bold text-red-600">{appointmentReport.data.stats?.byStatus?.CANCELLED || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">No Show</p><p className="text-2xl font-bold text-red-600">{appointmentReport.data.stats?.byStatus?.NO_SHOW || 0}</p></CardContent></Card>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-medium">By Type</h4>
                    <div className="grid gap-2 md:grid-cols-4">
                      {Object.entries(appointmentReport.data.stats?.byType || {}).map(([type, count]) => (
                        <Card key={type}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{type}</p><p className="text-xl font-bold">{count}</p></CardContent></Card>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-medium">By Doctor</h4>
                    <div className="grid gap-2 md:grid-cols-4">
                      {Object.entries(appointmentReport.data.stats?.byDoctor || {}).map(([doctor, count]) => (
                        <Card key={doctor}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{doctor}</p><p className="text-xl font-bold">{count}</p></CardContent></Card>
                      ))}
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('appointments')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available for selected period</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="revenue">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Revenue Overview</CardTitle></CardHeader><CardContent>
              {revenueReport?.data?.payments ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Revenue</p><p className="text-2xl font-bold">{formatCurrency(revenueReport.data.stats?.totalRevenue || 0)}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Transactions</p><p className="text-2xl font-bold">{revenueReport.data.stats?.totalTransactions || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Avg Transaction</p><p className="text-2xl font-bold">{formatCurrency(revenueReport.data.stats?.averageTransaction || 0)}</p></CardContent></Card>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-medium">By Payment Method</h4>
                    <div className="grid gap-2 md:grid-cols-4">
                      {Object.entries(revenueReport.data.stats?.byMethod || {}).map(([method, amount]) => (
                        <Card key={method}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{method}</p><p className="text-xl font-bold">{formatCurrency(amount)}</p></CardContent></Card>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-medium">By Category</h4>
                    <div className="grid gap-2 md:grid-cols-4">
                      {Object.entries(revenueReport.data.stats?.byCategory || {}).map(([category, amount]) => (
                        <Card key={category}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{category}</p><p className="text-xl font-bold">{formatCurrency(amount)}</p></CardContent></Card>
                      ))}
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('revenue')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available for selected period</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="patients">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Patient Statistics</CardTitle></CardHeader><CardContent>
              {patientReport?.data ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Patients</p><p className="text-2xl font-bold">{patientReport.data.total || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">New This Month</p><p className="text-2xl font-bold">{patientReport.data.byGender || 0}</p></CardContent></Card>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('patients')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="inventory">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Inventory Report</CardTitle></CardHeader><CardContent>
              {inventoryReport?.data ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Items</p><p className="text-2xl font-bold">{inventoryReport.data.stats?.totalItems || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Value</p><p className="text-2xl font-bold">{formatCurrency(inventoryReport.data.stats?.totalValue || 0)}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Low Stock</p><p className="text-2xl font-bold text-yellow-600">{inventoryReport.data.stats?.lowStock || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Expiring</p><p className="text-2xl font-bold text-red-600">{inventoryReport.data.stats?.expiring || 0}</p></CardContent></Card>
                  </div>
                  <div className="space-y-4">
                    <h4 className="font-medium">By Category</h4>
                    <div className="grid gap-2 md:grid-cols-4">
                      {Object.entries(inventoryReport.data.stats?.byCategory || {}).map(([category, data]) => (
                        <Card key={category}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{category}</p><p className="text-xl font-bold">{data.count}</p><p className="text-sm text-muted-foreground">Qty: {data.totalQuantity}</p></CardContent></Card>
                      ))}
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('inventory')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="laboratory">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Laboratory Report</CardTitle></CardHeader><CardContent>
              {labReport?.data ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Orders</p><p className="text-2xl font-bold">{labReport.data.totalOrders || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Pending</p><p className="text-2xl font-bold text-yellow-600">{labReport.data.pendingResults || 0}</p></CardContent></Card>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('laboratory')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="imaging">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Imaging Report</CardTitle></CardHeader><CardContent>
              {imagingReport?.data ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Orders</p><p className="text-2xl font-bold">{imagingReport.data.totalOrders || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Pending Reports</p><p className="text-2xl font-bold text-yellow-600">{imagingReport.data.pendingReports || 0}</p></CardContent></Card>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('imaging')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="bed-occupancy">
          <div className="space-y-6">
            <Card><CardHeader><CardTitle>Bed Occupancy</CardTitle></CardHeader><CardContent>
              {bedOccupancyReport?.data ? (
                <div className="space-y-4">
                  <div className="grid gap-4 md:grid-cols-4">
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Total Beds</p><p className="text-2xl font-bold">{bedOccupancyReport.data.summary?.totalBeds || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Occupied</p><p className="text-2xl font-bold">{bedOccupancyReport.data.summary?.totalOccupied || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Available</p><p className="text-2xl font-bold text-green-600">{bedOccupancyReport.data.summary?.totalAvailable || 0}</p></CardContent></Card>
                    <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">Occupancy Rate</p><p className="text-2xl font-bold">{bedOccupancyReport.data.summary?.overallOccupancyRate || 0}%</p></CardContent></Card>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead><tr className="border-b"><th className="text-left p-3">Ward</th><th className="text-left p-3">Type</th><th className="text-left p-3">Total</th><th className="text-left p-3">Occupied</th><th className="text-left p-3">Available</th><th className="text-left p-3">Rate</th></tr></thead>
                      <tbody>
                        {bedOccupancyReport.data.wards?.map((ward: any) => (
                          <tr key={ward.wardId} className="border-b"><td className="p-3">{ward.wardName}</td><td className="p-3">{ward.wardType}</td><td className="p-3">{ward.totalBeds}</td><td className="p-3">{ward.occupied}</td><td className="p-3">{ward.available}</td><td className="p-3">{ward.occupancyRate}%</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Button variant="outline" onClick={() => handleExport('bed-occupancy')}>
                    <Download className="mr-2 h-4 w-4" />
                    Export Full Report
                  </Button>
                </div>
              ) : (
                <p className="text-center text-muted-foreground py-8">No data available</p>
              )}
            </CardContent></Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight, AlertCircle, CheckCircle, DollarSign, FileText, Download, Users, Bed, AlertTriangle, Calendar, Pill, FlaskConical, Scan, TrendingUp, ArrowDownRight, ArrowUpRight, Bed } from 'lucide-react';