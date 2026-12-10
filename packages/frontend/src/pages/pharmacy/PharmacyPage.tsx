import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SelectField } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { DataTable, Column } from '@/components/ui/table';
import { LoadingSpinner, Skeleton } from '@/components/ui/loading-spinner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { pharmacyApi } from '@/services/api';
import { toast } from '@/components/ui/toaster';
import {
  Search,
  Plus,
  Filter,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Edit,
  Eye,
  Pill,
  Package,
  Truck,
  AlertTriangle,
  Clock,
} from 'lucide-react';
import { formatDate, formatCurrency, cn } from '@/utils/cn';
import { InventoryCategory } from '@healthcare/shared-constants';

const medicationCategoryOptions = [
  { value: '', label: 'All Categories' },
  ...Object.entries(InventoryCategory).map(([key, value]) => ({ value: key, label: key.replace('_', ' ') })),
];

const inventoryTabs = [
  { value: 'medications', label: 'Medications', icon: Pill },
  { value: 'inventory', label: 'Inventory', icon: Package },
  { value: 'stock-movements', label: 'Stock Movements', icon: Truck },
  { value: 'dispensing', label: 'Dispensing Logs', icon: Clock },
  { value: 'vendors', label: 'Vendors', icon: Truck },
  { value: 'purchase-orders', label: 'Purchase Orders', icon: Package },
];

const medicationColumns: Column<any>[] = [
  { key: 'name', header: 'Name', render: (row) => <p className="font-medium">{row.name}</p> },
  { key: 'genericName', header: 'Generic Name', render: (row) => row.genericName || '-' },
  { key: 'category', header: 'Category', render: (row) => <Badge variant="outline">{row.category}</Badge> },
  { key: 'strength', header: 'Strength', render: (row) => row.strength },
  { key: 'form', header: 'Form', render: (row) => row.form },
  { key: 'price', header: 'Price', render: (row) => formatCurrency(row.price) },
  { key: 'requiresPrescription', header: 'Rx Only', render: (row) => row.requiresPrescription ? <Badge variant="secondary">Yes</Badge> : <Badge variant="outline">No</Badge> },
  { key: 'isActive', header: 'Status', render: (row) => row.isActive ? <Badge variant="success">Active</Badge> : <Badge variant="secondary">Inactive</Badge> },
];

const inventoryColumns: Column<any>[] = [
  { key: 'item', header: 'Item', render: (row) => (
    <div>
      <p className="font-medium">{row.name}</p>
      <p className="text-sm text-muted-foreground">{row.itemId}</p>
    </div>
  )},
  { key: 'category', header: 'Category', render: (row) => <Badge variant="outline">{row.category}</Badge> },
  { key: 'quantity', header: 'Qty', render: (row) => (
    <span className={cn(row.quantity <= 0 ? 'text-red-600' : row.quantity <= row.minimumStock ? 'text-yellow-600' : 'text-green-600', 'font-medium')}>
      {row.quantity} {row.unit}
    </span>
  )},
  { key: 'minStock', header: 'Min', render: (row) => row.minimumStock },
  { key: 'reorderLevel', header: 'Reorder', render: (row) => row.reorderLevel },
  { key: 'unitCost', header: 'Cost', render: (row) => formatCurrency(row.unitCost) },
  { key: 'sellingPrice', header: 'Price', render: (row) => formatCurrency(row.sellingPrice) },
  { key: 'expiry', header: 'Expiry', render: (row) => row.expiryDate ? formatDate(row.expiryDate) : '-' },
  { key: 'status', header: 'Status', render: (row) => (
    row.quantity <= 0 ? <Badge variant="destructive">Out of Stock</Badge> :
    row.quantity <= row.minimumStock ? <Badge variant="warning">Low Stock</Badge> :
    row.expiryDate && new Date(row.expiryDate) <= new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) ? <Badge variant="warning">Expiring Soon</Badge> :
    <Badge variant="success">OK</Badge>
  )},
];

const stockMovementColumns: Column<any>[] = [
  { key: 'date', header: 'Date', render: (row) => formatDateTime(row.createdAt) },
  { key: 'item', header: 'Item', render: (row) => row.item?.name || '-' },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type}</Badge> },
  { key: 'quantity', header: 'Qty', render: (row) => {
    const isIn = ['PURCHASE', 'TRANSFER_IN', 'RETURN', 'ADJUSTMENT'].includes(row.type);
    return <span className={cn(isIn ? 'text-green-600' : 'text-red-600', 'font-medium')}>
      {isIn ? '+' : '-'}{row.quantity}
    </span>;
  }},
  { key: 'unitCost', header: 'Unit Cost', render: (row) => formatCurrency(row.unitCost) },
  { key: 'totalCost', header: 'Total', render: (row) => formatCurrency(row.totalCost) },
  { key: 'reference', header: 'Reference', render: (row) => row.referenceType ? `${row.referenceType}: ${row.referenceId}` : '-' },
];

const dispensingColumns: Column<any>[] = [
  { key: 'date', header: 'Date', render: (row) => formatDateTime(row.dispensedAt) },
  { key: 'prescription', header: 'Prescription', render: (row) => row.prescription?.prescriptionId || '-' },
  { key: 'patient', header: 'Patient', render: (row) => row.prescription?.patient?.user?.firstName + ' ' + row.prescription?.patient?.user?.lastName },
  { key: 'medication', header: 'Medication', render: (row) => row.medication?.name || '-' },
  { key: 'quantity', header: 'Qty', render: (row) => row.quantityDispensed },
  { key: 'pharmacist', header: 'Pharmacist', render: (row) => row.pharmacist?.user?.firstName + ' ' + row.pharmacist?.user?.lastName },
  { key: 'batch', header: 'Batch', render: (row) => row.batchNumber || '-' },
];

export function PharmacyPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('medications');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);

  const { data: medications, isLoading: medsLoading } = useQuery({
    queryKey: ['medications', page, limit, search, category],
    queryFn: () => pharmacyApi.getMedications({ page, limit, search, category }),
  });

  const { data: inventory, isLoading: invLoading } = useQuery({
    queryKey: ['inventory', page, limit, search, category],
    queryFn: () => pharmacyApi.getInventory({ page, limit, search, category }),
  });

  const { data: stockMovements, isLoading: movLoading } = useQuery({
    queryKey: ['stock-movements', page, limit],
    queryFn: () => pharmacyApi.getStockMovements({ page, limit }),
  });

  const { data: dispensingLogs, isLoading: dispLoading } = useQuery({
    queryKey: ['dispensing-logs', page, limit],
    queryFn: () => pharmacyApi.getDispensingLogs({ page, limit }),
  });

  const { data: stats } = useQuery({
    queryKey: ['pharmacy-stats'],
    queryFn: () => pharmacyApi.getStats(),
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Pharmacy</h1>
          <p className="text-muted-foreground">Manage medications, inventory, and dispensing</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <a href="/pharmacy/medications/new">
              <Plus className="mr-2 h-4 w-4" />
              Add Medication
            </a>
          </Button>
          <Button variant="outline" asChild>
            <a href="/pharmacy/inventory/new">
              <Plus className="mr-2 h-4 w-4" />
              Add Inventory Item
            </a>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Medications</p>
                <p className="text-2xl font-bold">{stats?.data?.totalMedications || 0}</p>
              </div>
              <div className="h-12 w-12 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
                <Pill className="h-6 w-6 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Inventory Items</p>
                <p className="text-2xl font-bold">{stats?.data?.totalInventoryItems || 0}</p>
              </div>
              <div className="h-12 w-12 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
                <Package className="h-6 w-6 text-green-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Low Stock Items</p>
                <p className="text-2xl font-bold text-yellow-600">{stats?.data?.lowStockItems || 0}</p>
              </div>
              <div className="h-12 w-12 rounded-lg bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center">
                <AlertTriangle className="h-6 w-6 text-yellow-600" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Today's Dispensing</p>
                <p className="text-2xl font-bold">{stats?.data?.todayDispensing || 0}</p>
              </div>
              <div className="h-12 w-12 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center">
                <Clock className="h-6 w-6 text-purple-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3 md:grid-cols-6">
          {inventoryTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="medications">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search medications..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
              </div>
              <SelectField
                options={medicationCategoryOptions}
                value={category}
                onChange={setCategory}
                placeholder="Category"
                className="w-full sm:w-48"
              />
            </div>
            <Card>
              <CardContent className="p-0">
                {medsLoading ? (
                  <div className="p-4">{Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4 p-4 border-b">
                      <Skeleton className="h-10 w-10 rounded" />
                      <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
                    </div>
                  ))}</div>
                ) : medications ? (
                  <>
                    <DataTable
                      columns={medicationColumns}
                      data={medications.data.medications}
                      keyExtractor={(row) => row.id}
                      isLoading={medsLoading}
                      emptyMessage="No medications found"
                    />
                    <div className="border-t px-4 py-3 flex items-center justify-between">
                      <p className="text-sm text-muted-foreground">
                        Showing {(page - 1) * limit + 1} to {Math.min(page * limit, medications.data.pagination.total)} of {medications.data.pagination.total}
                      </p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
                        <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= medications.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </>
                ) : null}
              </Card>
            </div>
          </TabsContent>

        <TabsContent value="inventory">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Search inventory..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" />
              </div>
              <SelectField
                options={medicationCategoryOptions}
                value={category}
                onChange={setCategory}
                placeholder="Category"
                className="w-full sm:w-48"
              />
            </div>
            <Card>
              <CardContent className="p-0">
                {invLoading ? (
                  <div className="p-4">{Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="flex items-center gap-4 p-4 border-b">
                      <Skeleton className="h-10 w-10 rounded" />
                      <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
                    </div>
                  ))}</div>
                ) : inventory ? (
                  <>
                    <DataTable
                      columns={inventoryColumns}
                      data={inventory.data.items}
                      keyExtractor={(row) => row.id}
                      isLoading={invLoading}
                      emptyMessage="No inventory items found"
                    />
                    <div className="border-t px-4 py-3 flex items-center justify-between">
                      <p className="text-sm text-muted-foreground">
                        Showing {(page - 1) * limit + 1} to {Math.min(page * limit, inventory.data.pagination.total)} of {inventory.data.pagination.total}
                      </p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
                        <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= inventory.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button>
                      </div>
                    </div>
                  </>
                ) : null}
              </Card>
            </div>
          </TabsContent>

        <TabsContent value="stock-movements">
          <Card>
            <CardContent className="p-0">
              {movLoading ? (
                <div className="p-4">{Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4 p-4 border-b">
                    <Skeleton className="h-10 w-10 rounded" />
                    <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
                  </div>
                ))}</div>
              ) : stockMovements ? (
                <>
                  <DataTable
                    columns={stockMovementColumns}
                    data={stockMovements.data.movements}
                    keyExtractor={(row) => row.id}
                    isLoading={movLoading}
                    emptyMessage="No stock movements found"
                  />
                  <div className="border-t px-4 py-3 flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      Showing {(page - 1) * limit + 1} to {Math.min(page * limit, stockMovements.data.pagination.total)} of {stockMovements.data.pagination.total}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
                      <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= stockMovements.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </>
              ) : null}
            </Card>
          </TabsContent>

        <TabsContent value="dispensing">
          <Card>
            <CardContent className="p-0">
              {dispLoading ? (
                <div className="p-4">{Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-4 p-4 border-b">
                    <Skeleton className="h-10 w-10 rounded" />
                    <div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
                  </div>
                ))}</div>
              ) : dispensingLogs ? (
                <>
                  <DataTable
                    columns={dispensingColumns}
                    data={dispensingLogs.data.logs}
                    keyExtractor={(row) => row.id}
                    isLoading={dispLoading}
                    emptyMessage="No dispensing logs found"
                  />
                  <div className="border-t px-4 py-3 flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      Showing {(page - 1) * limit + 1} to {Math.min(page * limit, dispensingLogs.data.pagination.total)} of {dispensingLogs.data.pagination.total}
                    </p>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button>
                      <Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= dispensingLogs.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button>
                    </div>
                  </div>
                </>
              ) : null}
            </Card>
          </TabsContent>

        <TabsContent value="vendors">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Vendors</CardTitle>
              <Button asChild><a href="/pharmacy/vendors/new"><Plus className="mr-2 h-4 w-4" /> Add Vendor</a></Button>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground py-8">Vendor management coming soon...</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="purchase-orders">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Purchase Orders</CardTitle>
              <Button asChild><a href="/pharmacy/purchase-orders/new"><Plus className="mr-2 h-4 w-4" /> New Order</a></Button>
            </CardHeader>
            <CardContent>
              <p className="text-center text-muted-foreground py-8">Purchase order management coming soon...</p>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

import { ChevronLeft, ChevronRight } from 'lucide-react';