import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { api } from '../store/api';
import type { Workspace, StateRegistration, RegulatoryFiling } from '../types';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

function genId() {
  return crypto.randomUUID();
}

const REG_TYPES = ['Formation', 'Foreign Qualification', 'DBA'] as const;
const REG_STATUSES = ['Active', 'Pending', 'Expired', 'Due Soon', 'Lapsed'] as const;
const FILING_TYPES = ['SEC Form D', 'BOI Report', 'Annual Report', 'Other'] as const;
const FILING_STATUSES = ['Filed', 'Pending', 'Due Soon', 'Overdue'] as const;

function statusBadgeClass(status: string) {
  const s = status.toLowerCase();
  if (s === 'active' || s === 'filed') return 'bg-green-100 text-green-700 border-green-200';
  if (s === 'pending' || s === 'due soon') return 'bg-yellow-100 text-yellow-700 border-yellow-200';
  if (s === 'expired' || s === 'overdue' || s === 'lapsed') return 'bg-red-100 text-red-700 border-red-200';
  return 'bg-muted text-muted-foreground border-border';
}

function fmtDate(d: string | null) {
  if (!d) return '—';
  return new Date(d).toLocaleDateString();
}

// ── State Registration dialog form ────────────────────────────────────────────

interface RegForm {
  workspaceId: string;
  state: string;
  regType: string;
  status: string;
  filedDate: string;
  dueDate: string;
  notes: string;
}

const emptyRegForm: RegForm = {
  workspaceId: '',
  state: '',
  regType: 'Formation',
  status: 'Active',
  filedDate: '',
  dueDate: '',
  notes: '',
};

// ── Regulatory Filing dialog form ─────────────────────────────────────────────

interface FilingForm {
  workspaceId: string;
  filingType: string;
  description: string;
  status: string;
  filedDate: string;
  dueDate: string;
  notes: string;
}

const emptyFilingForm: FilingForm = {
  workspaceId: '',
  filingType: 'Annual Report',
  description: '',
  status: 'Pending',
  filedDate: '',
  dueDate: '',
  notes: '',
};

export default function ComplianceMonitor() {
  const { portfolioId } = useParams<{ portfolioId: string }>();
  const [portfolioName, setPortfolioName] = useState('');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [registrations, setRegistrations] = useState<StateRegistration[]>([]);
  const [filings, setFilings] = useState<RegulatoryFiling[]>([]);
  const [loading, setLoading] = useState(true);

  // Registration CRUD
  const [regDialogOpen, setRegDialogOpen] = useState(false);
  const [regEditTarget, setRegEditTarget] = useState<StateRegistration | null>(null);
  const [regForm, setRegForm] = useState<RegForm>(emptyRegForm);
  const [regSaving, setRegSaving] = useState(false);
  const [regDeleteTarget, setRegDeleteTarget] = useState<StateRegistration | null>(null);

  // Filing CRUD
  const [filingDialogOpen, setFilingDialogOpen] = useState(false);
  const [filingEditTarget, setFilingEditTarget] = useState<RegulatoryFiling | null>(null);
  const [filingForm, setFilingForm] = useState<FilingForm>(emptyFilingForm);
  const [filingSaving, setFilingSaving] = useState(false);
  const [filingDeleteTarget, setFilingDeleteTarget] = useState<RegulatoryFiling | null>(null);

  useEffect(() => {
    if (portfolioId) load();
  }, [portfolioId]);

  async function load() {
    try {
      const [portfolios, wss] = await Promise.all([
        api.portfolios.list(),
        api.workspaces.list(portfolioId!),
      ]);
      const p = portfolios.find((x) => x.id === portfolioId);
      setPortfolioName(p?.name ?? '');
      setWorkspaces(wss);

      // Load all registrations and filings for all workspaces in parallel
      const [allRegs, allFilings] = await Promise.all([
        Promise.all(wss.map((ws) => api.registrations.list(ws.id))).then((arr) => arr.flat()),
        Promise.all(wss.map((ws) => api.filings.list(ws.id))).then((arr) => arr.flat()),
      ]);
      setRegistrations(allRegs);
      setFilings(allFilings);
    } catch (e: any) {
      toast.error('Failed to load: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  function wsName(id: string) {
    return workspaces.find((w) => w.id === id)?.name ?? id;
  }

  // ── Registrations ──────────────────────────────────────────────────────────

  function openNewReg() {
    setRegEditTarget(null);
    setRegForm(emptyRegForm);
    setRegDialogOpen(true);
  }

  function openEditReg(r: StateRegistration) {
    setRegEditTarget(r);
    setRegForm({
      workspaceId: r.workspaceId,
      state: r.state,
      regType: r.regType,
      status: r.status,
      filedDate: r.filedDate ? r.filedDate.substring(0, 10) : '',
      dueDate: r.dueDate ? r.dueDate.substring(0, 10) : '',
      notes: r.notes,
    });
    setRegDialogOpen(true);
  }

  async function handleSaveReg() {
    if (!regForm.workspaceId || !regForm.state.trim()) {
      toast.error('Entity and State are required');
      return;
    }
    setRegSaving(true);
    try {
      const payload: Partial<StateRegistration> = {
        workspaceId: regForm.workspaceId,
        state: regForm.state,
        regType: regForm.regType,
        status: regForm.status,
        filedDate: regForm.filedDate || null,
        dueDate: regForm.dueDate || null,
        notes: regForm.notes,
      };
      if (regEditTarget) {
        const updated = await api.registrations.update(regForm.workspaceId, regEditTarget.id, payload);
        setRegistrations((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        toast.success('Registration updated');
      } else {
        const created = await api.registrations.create(regForm.workspaceId, { ...payload, id: genId() });
        setRegistrations((prev) => [...prev, created]);
        toast.success('Registration added');
      }
      setRegDialogOpen(false);
    } catch (e: any) {
      toast.error('Save failed: ' + e.message);
    } finally {
      setRegSaving(false);
    }
  }

  async function handleDeleteReg() {
    if (!regDeleteTarget) return;
    try {
      await api.registrations.delete(regDeleteTarget.workspaceId, regDeleteTarget.id);
      setRegistrations((prev) => prev.filter((r) => r.id !== regDeleteTarget.id));
      toast.success('Registration deleted');
    } catch (e: any) {
      toast.error('Delete failed: ' + e.message);
    } finally {
      setRegDeleteTarget(null);
    }
  }

  // ── Filings ───────────────────────────────────────────────────────────────

  function openNewFiling() {
    setFilingEditTarget(null);
    setFilingForm(emptyFilingForm);
    setFilingDialogOpen(true);
  }

  function openEditFiling(f: RegulatoryFiling) {
    setFilingEditTarget(f);
    setFilingForm({
      workspaceId: f.workspaceId,
      filingType: f.filingType,
      description: f.description,
      status: f.status,
      filedDate: f.filedDate ? f.filedDate.substring(0, 10) : '',
      dueDate: f.dueDate ? f.dueDate.substring(0, 10) : '',
      notes: f.notes,
    });
    setFilingDialogOpen(true);
  }

  async function handleSaveFiling() {
    if (!filingForm.workspaceId) {
      toast.error('Entity is required');
      return;
    }
    setFilingSaving(true);
    try {
      const payload: Partial<RegulatoryFiling> = {
        workspaceId: filingForm.workspaceId,
        filingType: filingForm.filingType,
        description: filingForm.description,
        status: filingForm.status,
        filedDate: filingForm.filedDate || null,
        dueDate: filingForm.dueDate || null,
        notes: filingForm.notes,
      };
      if (filingEditTarget) {
        const updated = await api.filings.update(filingForm.workspaceId, filingEditTarget.id, payload);
        setFilings((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
        toast.success('Filing updated');
      } else {
        const created = await api.filings.create(filingForm.workspaceId, { ...payload, id: genId() });
        setFilings((prev) => [...prev, created]);
        toast.success('Filing added');
      }
      setFilingDialogOpen(false);
    } catch (e: any) {
      toast.error('Save failed: ' + e.message);
    } finally {
      setFilingSaving(false);
    }
  }

  async function handleDeleteFiling() {
    if (!filingDeleteTarget) return;
    try {
      await api.filings.delete(filingDeleteTarget.workspaceId, filingDeleteTarget.id);
      setFilings((prev) => prev.filter((f) => f.id !== filingDeleteTarget.id));
      toast.success('Filing deleted');
    } catch (e: any) {
      toast.error('Delete failed: ' + e.message);
    } finally {
      setFilingDeleteTarget(null);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <p className="text-sm text-muted-foreground">
        <Link to="/" className="hover:underline">Portfolios</Link>
        {' / '}
        <Link to={`/portfolios/${portfolioId}`} className="hover:underline">{portfolioName}</Link>
        {' / Compliance Monitor'}
      </p>

      <h1 className="text-2xl font-bold">Compliance Monitor</h1>

      <Tabs defaultValue="registrations">
        <TabsList>
          <TabsTrigger value="registrations">State Registrations</TabsTrigger>
          <TabsTrigger value="regulatory">Other Regulatory</TabsTrigger>
        </TabsList>

        {/* ── State Registrations tab ────────────────────────────────────── */}
        <TabsContent value="registrations" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>State Registrations</CardTitle>
              <Button size="sm" onClick={openNewReg}>
                <Plus className="h-4 w-4 mr-2" />
                Add Registration
              </Button>
            </CardHeader>
            <CardContent>
              {registrations.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">No registrations yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entity</TableHead>
                      <TableHead>State</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Filed</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {registrations.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">{wsName(r.workspaceId)}</TableCell>
                        <TableCell>{r.state}</TableCell>
                        <TableCell>{r.regType}</TableCell>
                        <TableCell>
                          <span className={cn(
                            'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
                            statusBadgeClass(r.status)
                          )}>
                            {r.status}
                          </span>
                        </TableCell>
                        <TableCell>{fmtDate(r.filedDate)}</TableCell>
                        <TableCell>{fmtDate(r.dueDate)}</TableCell>
                        <TableCell className="max-w-xs truncate text-muted-foreground">
                          {r.notes || '—'}
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditReg(r)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setRegDeleteTarget(r)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Other Regulatory tab ────────────────────────────────────────── */}
        <TabsContent value="regulatory" className="mt-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0">
              <CardTitle>Other Regulatory Filings</CardTitle>
              <Button size="sm" onClick={openNewFiling}>
                <Plus className="h-4 w-4 mr-2" />
                Add Filing
              </Button>
            </CardHeader>
            <CardContent>
              {filings.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4">No filings yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Entity</TableHead>
                      <TableHead>Filing Type</TableHead>
                      <TableHead>Description</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Filed</TableHead>
                      <TableHead>Due</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filings.map((f) => (
                      <TableRow key={f.id}>
                        <TableCell className="font-medium">{wsName(f.workspaceId)}</TableCell>
                        <TableCell>{f.filingType}</TableCell>
                        <TableCell className="max-w-xs truncate">{f.description || '—'}</TableCell>
                        <TableCell>
                          <span className={cn(
                            'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
                            statusBadgeClass(f.status)
                          )}>
                            {f.status}
                          </span>
                        </TableCell>
                        <TableCell>{fmtDate(f.filedDate)}</TableCell>
                        <TableCell>{fmtDate(f.dueDate)}</TableCell>
                        <TableCell className="max-w-xs truncate text-muted-foreground">
                          {f.notes || '—'}
                        </TableCell>
                        <TableCell className="text-right space-x-1">
                          <Button variant="ghost" size="icon" onClick={() => openEditFiling(f)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setFilingDeleteTarget(f)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ── Add/Edit Registration dialog ──────────────────────────────────── */}
      <Dialog open={regDialogOpen} onOpenChange={setRegDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{regEditTarget ? 'Edit Registration' : 'Add Registration'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Entity</Label>
              <Select
                value={regForm.workspaceId}
                onValueChange={(v) => setRegForm((f) => ({ ...f, workspaceId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select entity" />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((ws) => (
                    <SelectItem key={ws.id} value={ws.id}>{ws.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reg-state">State</Label>
              <Input
                id="reg-state"
                value={regForm.state}
                onChange={(e) => setRegForm((f) => ({ ...f, state: e.target.value }))}
                placeholder="DE"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Registration Type</Label>
                <Select
                  value={regForm.regType}
                  onValueChange={(v) => setRegForm((f) => ({ ...f, regType: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {REG_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={regForm.status}
                  onValueChange={(v) => setRegForm((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {REG_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="reg-filed">Filed Date</Label>
                <Input
                  id="reg-filed"
                  type="date"
                  value={regForm.filedDate}
                  onChange={(e) => setRegForm((f) => ({ ...f, filedDate: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reg-due">Due Date</Label>
                <Input
                  id="reg-due"
                  type="date"
                  value={regForm.dueDate}
                  onChange={(e) => setRegForm((f) => ({ ...f, dueDate: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="reg-notes">Notes</Label>
              <Textarea
                id="reg-notes"
                value={regForm.notes}
                onChange={(e) => setRegForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRegDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveReg} disabled={regSaving}>
              {regSaving ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add/Edit Filing dialog ─────────────────────────────────────────── */}
      <Dialog open={filingDialogOpen} onOpenChange={setFilingDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{filingEditTarget ? 'Edit Filing' : 'Add Filing'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>Entity</Label>
              <Select
                value={filingForm.workspaceId}
                onValueChange={(v) => setFilingForm((f) => ({ ...f, workspaceId: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select entity" />
                </SelectTrigger>
                <SelectContent>
                  {workspaces.map((ws) => (
                    <SelectItem key={ws.id} value={ws.id}>{ws.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Filing Type</Label>
                <Select
                  value={filingForm.filingType}
                  onValueChange={(v) => setFilingForm((f) => ({ ...f, filingType: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FILING_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select
                  value={filingForm.status}
                  onValueChange={(v) => setFilingForm((f) => ({ ...f, status: v }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {FILING_STATUSES.map((s) => (
                      <SelectItem key={s} value={s}>{s}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fil-desc">Description</Label>
              <Input
                id="fil-desc"
                value={filingForm.description}
                onChange={(e) => setFilingForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Brief description"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="fil-filed">Filed Date</Label>
                <Input
                  id="fil-filed"
                  type="date"
                  value={filingForm.filedDate}
                  onChange={(e) => setFilingForm((f) => ({ ...f, filedDate: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="fil-due">Due Date</Label>
                <Input
                  id="fil-due"
                  type="date"
                  value={filingForm.dueDate}
                  onChange={(e) => setFilingForm((f) => ({ ...f, dueDate: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="fil-notes">Notes</Label>
              <Textarea
                id="fil-notes"
                value={filingForm.notes}
                onChange={(e) => setFilingForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFilingDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveFiling} disabled={filingSaving}>
              {filingSaving ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete registration confirmation */}
      <AlertDialog open={!!regDeleteTarget} onOpenChange={(open) => !open && setRegDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Registration</AlertDialogTitle>
            <AlertDialogDescription>
              Delete this {regDeleteTarget?.regType} registration in {regDeleteTarget?.state}?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteReg}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete filing confirmation */}
      <AlertDialog open={!!filingDeleteTarget} onOpenChange={(open) => !open && setFilingDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Filing</AlertDialogTitle>
            <AlertDialogDescription>
              Delete this {filingDeleteTarget?.filingType} filing?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteFiling}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
