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
import { Textarea } from '@/components/ui/textarea';
import { useForm } from 'react-hook_form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { clinicalNotesApi, patientApi } from '@/services/api';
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
  FileText,
  Stethoscope,
  User,
  Lock,
  Tag,
  Loader2,
} from 'lucide-react';
import { formatDate, formatDateTime, cn } from '@/utils/cn';

const noteTypeOptions = [
  { value: '', label: 'All Types' },
  { value: 'PROGRESS', label: 'Progress Note' },
  { value: 'CONSULTATION', label: 'Consultation' },
  { value: 'DISCHARGE', label: 'Discharge Summary' },
  { value: 'TRANSFER', label: 'Transfer Note' },
  { value: 'OPERATIVE', label: 'Operative Note' },
  { value: 'PROCEDURE', label: 'Procedure Note' },
  { value: 'NURSING', label: 'Nursing Note' },
  { value: 'PHYSIOTHERAPY', label: 'Physiotherapy' },
  { value: 'DIETARY', label: 'Dietary' },
  { value: 'SOCIAL_WORK', label: 'Social Work' },
  { value: 'OTHER', label: 'Other' },
];

const noteTabs = [
  { value: 'all', label: 'All Notes', icon: FileText },
  { value: 'my', label: 'My Notes', icon: User },
  { value: 'confidential', label: 'Confidential', icon: Lock },
];

const noteColumns: Column<any>[] = [
  {
    key: 'note',
    header: 'Note',
    render: (row) => (
      <div>
        <p className="font-medium">{row.title}</p>
        <p className="text-sm text-muted-foreground line-clamp-2">{row.content}</p>
      </div>
    ),
  },
  { key: 'type', header: 'Type', render: (row) => <Badge variant="outline">{row.type}</Badge> },
  {
    key: 'patient',
    header: 'Patient',
    render: (row) => (
      <p className="text-sm">{row.patient?.user?.firstName} {row.patient?.user?.lastName} ({row.patient?.patientId})</p>
    ),
  },
  {
    key: 'author',
    header: 'Author',
    render: (row) => <p className="text-sm">Dr. {row.author?.user?.firstName} {row.author?.user?.lastName}</p>,
  },
  {
    key: 'date',
    header: 'Date',
    render: (row) => formatDateTime(row.createdAt),
  },
  {
    key: 'confidential',
    header: 'Confidential',
    render: (row) => row.isConfidential ? <Lock className="h-4 w-4 text-red-600" /> : '-',
  },
  {
    key: 'tags',
    header: 'Tags',
    render: (row) => row.tags?.length ? (
      <div className="flex flex-wrap gap-1">
        {row.tags.map((tag: string) => <Badge key={tag} variant="secondary" className="text-xs">{tag}</Badge>)}
      </div>
    ) : '-',
  },
  {
    key: 'actions',
    header: 'Actions',
    render: (row) => (
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <a href={`/clinical-notes/${row.id}`}>
            <Eye className="h-4 w-4" />
          </a>
        </Button>
      </div>
    ),
  },
];

export function ClinicalNotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState('all');
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [viewDialogOpen, setViewDialogOpen] = useState(false);
  const [viewingNote, setViewingNote] = useState<any>(null);

  const { data: notes, isLoading: loading } = useQuery({
    queryKey: ['clinical-notes', activeTab, page, limit, search, type],
    queryFn: () => clinicalNotesApi.list({ page, limit, search, type }),
  });

  const { data: patients } = useQuery({
    queryKey: ['patients-list'],
    queryFn: () => patientApi.list({ limit: 100 }),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => clinicalNotesApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clinical-notes'] });
      toast({ title: 'Note created', variant: 'success' });
      setCreateDialogOpen(false);
    },
    onError: (error: any) => toast({ title: 'Failed to create note', description: error.message, variant: 'destructive' }),
  });

  const { register, handleSubmit, formState: { errors }, reset, watch, setValue } = useForm({
    resolver: zodResolver(z.object({
      patientId: z.string().uuid('Patient is required'),
      type: z.enum(['PROGRESS', 'CONSULTATION', 'DISCHARGE', 'TRANSFER', 'OPERATIVE', 'PROCEDURE', 'NURSING', 'PHYSIOTHERAPY', 'DIETARY', 'SOCIAL_WORK', 'OTHER']),
      title: z.string().min(1, 'Title is required'),
      content: z.string().min(1, 'Content is required'),
      isConfidential: z.boolean().default(false),
      tags: z.array(z.string()).default([]),
    })),
  });

  const onCreateSubmit = (data: any) => {
    createMutation.mutate(data);
    reset();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Clinical Notes</h1>
          <p className="text-muted-foreground">Manage patient clinical notes and documentation</p>
        </div>
        <Button onClick={() => setCreateDialogOpen(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Note
        </Button>
      </div>

      <Tabs defaultValue={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="grid w-full grid-cols-3">
          {noteTabs.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2">
              <tab.icon className="h-4 w-4" />
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="all">
          <div className="space-y-4">
            <div className="flex gap-4">
              <div className="relative flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input placeholder="Search notes..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-10" /></div>
              <SelectField options={noteTypeOptions} value={type} onChange={(e) => setType(e.target.value)} placeholder="Type" className="w-full sm:w-40" />
            </div>
            <Card><CardContent className="p-0">
              {loading ? (<div className="p-4">{Array.from({ length: 5 }).map((_, i) => (<div key={i} className="flex items-center gap-4 p-4 border-b"><Skeleton className="h-10 w-10 rounded" /><div className="flex-1 space-y-2"><Skeleton className="h-4 w-3/4" /><Skeleton className="h-3 w-1/2" /></div></div>))}</div>) : notes ? (
                <>
                  <DataTable columns={noteColumns} data={notes.data.notes} keyExtractor={(row) => row.id} isLoading={loading} emptyMessage="No clinical notes found" />
                  <div className="border-t px-4 py-3 flex items-center justify-between"><p className="text-sm text-muted-foreground">Showing {(page - 1) * limit + 1} to {Math.min(page * limit, notes.data.pagination.total)} of {notes.data.pagination.total}</p><div className="flex gap-2"><Button variant="outline" size="sm" onClick={() => setPage(page - 1)} disabled={page === 1}><ChevronLeft className="h-4 w-4" /></Button><Button variant="outline" size="sm" onClick={() => setPage(page + 1)} disabled={page >= notes.data.pagination.totalPages}><ChevronRight className="h-4 w-4" /></Button></div></div>
                </>
              ) : null}
            </CardContent></Card>
        </TabsContent>

        <TabsContent value="my">
          <Card><CardContent className="p-6"><p className="text-center text-muted-foreground">My notes view - coming soon</p></CardContent></Card>
        </TabsContent>

        <TabsContent value="confidential">
          <Card><CardContent className="p-6"><p className="text-center text-muted-foreground">Confidential notes - coming soon</p></CardContent></Card>
        </TabsContent>
      </Tabs>

      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent size="lg">
          <DialogHeader><DialogTitle>Create Clinical Note</DialogTitle></DialogHeader>
          <form onSubmit={handleSubmit(onCreateSubmit)} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="patientId">Patient *</Label>
                <SelectField
                  id="patientId"
                  options={patients?.data?.patients?.map((p: any) => ({
                    value: p.id,
                    label: `${p.user?.firstName} ${p.user?.lastName} (${p.patientId})`,
                  })) || []}
                  placeholder="Select patient"
                  error={errors.patientId?.message}
                  {...register('patientId')}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="type">Note Type *</Label>
                <SelectField
                  id="type"
                  options={[
                    { value: 'PROGRESS', label: 'Progress Note' },
                    { value: 'CONSULTATION', label: 'Consultation' },
                    { value: 'DISCHARGE', label: 'Discharge Summary' },
                    { value: 'TRANSFER', label: 'Transfer Note' },
                    { value: 'OPERATIVE', label: 'Operative Note' },
                    { value: 'PROCEDURE', label: 'Procedure Note' },
                    { value: 'NURSING', label: 'Nursing Note' },
                    { value: 'PHYSIOTHERAPY', label: 'Physiotherapy' },
                    { value: 'DIETARY', label: 'Dietary' },
                    { value: 'SOCIAL_WORK', label: 'Social Work' },
                    { value: 'OTHER', label: 'Other' },
                  ]}
                  error={errors.type?.message}
                  {...register('type')}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="title">Title *</Label>
              <Input id="title" error={errors.title?.message} {...register('title')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="content">Content *</Label>
              <Textarea id="content" rows={6} error={errors.content?.message} {...register('content')} />
            </div>
            <div className="flex items-center gap-2">
              <input type="checkbox" id="isConfidential" {...register('isConfidential')} className="h-4 w-4" />
              <Label htmlFor="isConfidential">Confidential Note</Label>
            </div>
            <div className="space-y-2">
              <Label>Tags</Label>
              <div className="space-y-2">
                {watch('tags')?.map((tag: string, index: number) => (
                  <div key={index} className="flex gap-2">
                    <Input
                      value={tag}
                      onChange={(e) => {
                        const tags = watch('tags') || [];
                        tags[index] = e.target.value;
                        setValue('tags', tags);
                      }}
                      placeholder="e.g., follow-up, urgent"
                      className="flex-1"
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      const tags = watch('tags') || [];
                      tags.splice(index, 1);
                      setValue('tags', tags);
                    }}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <Button type="button" variant="outline" size="sm" onClick={() => {
                  const tags = watch('tags') || [];
                  setValue('tags', [...tags, '']);
                }}>
                  <Plus className="mr-2 h-4 w-4" />
                  Add Tag
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCreateDialogOpen(false)}>Cancel</Button>
              <Button type="submit" loading={createMutation.isPending}>Create Note</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useForm, watch, setValue } from 'react-hook-form';