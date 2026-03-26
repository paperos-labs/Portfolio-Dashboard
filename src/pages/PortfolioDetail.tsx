import { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, ExternalLink, GitBranch, ShieldCheck } from 'lucide-react';
import { api } from '../store/api';
import type { Portfolio, Workspace } from '../types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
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

const ENTITY_TYPES = ['LLC', 'Corp', 'LP', 'Trust', 'Partnership', 'Other'] as const;
const STATUSES = ['Active', 'Pending', 'Dissolved'] as const;

function statusBadgeClass(status: string) {
  const s = status.toLowerCase();
  if (s === 'active') return 'bg-green-100 text-green-700 border-green-200';
  if (s === 'pending') return 'bg-yellow-100 text-yellow-700 border-yellow-200';
  if (s === 'dissolved') return 'bg-red-100 text-red-700 border-red-200';
  return 'bg-muted text-muted-foreground border-border';
}

interface WorkspaceForm {
  name: string;
  entityType: string;
  stateOfFormation: string;
  status: string;
  paperosWorkspaceId: string;
  paperosWorkspaceUrl: string;
  notes: string;
}

const emptyForm: WorkspaceForm = {
  name: '',
  entityType: 'LLC',
  stateOfFormation: '',
  status: 'Active',
  paperosWorkspaceId: '',
  paperosWorkspaceUrl: '',
  notes: '',
};

export default function PortfolioDetail() {
  const { portfolioId } = useParams<{ portfolioId: string }>();
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [loading, setLoading] = useState(true);

  const [editPortfolioOpen, setEditPortfolioOpen] = useState(false);
  const [portfolioForm, setPortfolioForm] = useState({ name: '', description: '' });

  const [wsDialogOpen, setWsDialogOpen] = useState(false);
  const [wsEditTarget, setWsEditTarget] = useState<Workspace | null>(null);
  const [wsForm, setWsForm] = useState<WorkspaceForm>(emptyForm);
  const [wsSaving, setWsSaving] = useState(false);
  const [wsDeleteTarget, setWsDeleteTarget] = useState<Workspace | null>(null);

  useEffect(() => {
    if (portfolioId) load();
  }, [portfolioId]);

  async function load() {
    try {
      const [portfolios, wss] = await Promise.all([
        api.portfolios.list(),
        api.workspaces.list(portfolioId!),
      ]);
      const found = portfolios.find((p) => p.id === portfolioId) ?? null;
      setPortfolio(found);
      setWorkspaces(wss);
    } catch (e: any) {
      toast.error('Failed to load: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  async function savePortfolio() {
    if (!portfolio) return;
    try {
      const updated = await api.portfolios.update(portfolio.id, portfolioForm);
      setPortfolio(updated);
      setEditPortfolioOpen(false);
      toast.success('Portfolio updated');
    } catch (e: any) {
      toast.error('Update failed: ' + e.message);
    }
  }

  function openEditPortfolio() {
    if (!portfolio) return;
    setPortfolioForm({ name: portfolio.name, description: portfolio.description });
    setEditPortfolioOpen(true);
  }

  function openNewWorkspace() {
    setWsEditTarget(null);
    setWsForm(emptyForm);
    setWsDialogOpen(true);
  }

  function openEditWorkspace(ws: Workspace) {
    setWsEditTarget(ws);
    setWsForm({
      name: ws.name,
      entityType: ws.entityType || 'LLC',
      stateOfFormation: ws.stateOfFormation || '',
      status: ws.status || 'Active',
      paperosWorkspaceId: ws.paperosWorkspaceId || '',
      paperosWorkspaceUrl: ws.paperosWorkspaceUrl || '',
      notes: ws.notes || '',
    });
    setWsDialogOpen(true);
  }

  async function handleSaveWorkspace() {
    if (!wsForm.name.trim()) {
      toast.error('Name is required');
      return;
    }
    setWsSaving(true);
    try {
      const payload: Partial<Workspace> = {
        name: wsForm.name,
        entityType: wsForm.entityType,
        stateOfFormation: wsForm.stateOfFormation,
        status: wsForm.status,
        paperosWorkspaceId: wsForm.paperosWorkspaceId || null,
        paperosWorkspaceUrl: wsForm.paperosWorkspaceUrl || null,
        notes: wsForm.notes,
      };
      if (wsEditTarget) {
        const updated = await api.workspaces.update(portfolioId!, wsEditTarget.id, payload);
        setWorkspaces((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
        toast.success('Workspace updated');
      } else {
        const created = await api.workspaces.create(portfolioId!, { ...payload, id: genId() });
        setWorkspaces((prev) => [...prev, created]);
        toast.success('Workspace added');
      }
      setWsDialogOpen(false);
    } catch (e: any) {
      toast.error('Save failed: ' + e.message);
    } finally {
      setWsSaving(false);
    }
  }

  async function handleDeleteWorkspace() {
    if (!wsDeleteTarget) return;
    try {
      await api.workspaces.delete(portfolioId!, wsDeleteTarget.id);
      setWorkspaces((prev) => prev.filter((w) => w.id !== wsDeleteTarget.id));
      toast.success('Workspace deleted');
    } catch (e: any) {
      toast.error('Delete failed: ' + e.message);
    } finally {
      setWsDeleteTarget(null);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }

  if (!portfolio) {
    return <p className="text-muted-foreground text-sm">Portfolio not found.</p>;
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm text-muted-foreground mb-1">
            <Link to="/" className="hover:underline">Portfolios</Link> / {portfolio.name}
          </p>
          <h1 className="text-2xl font-bold text-foreground">{portfolio.name}</h1>
          {portfolio.description && (
            <p className="mt-1 text-sm text-muted-foreground">{portfolio.description}</p>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={openEditPortfolio}>
          <Pencil className="h-4 w-4 mr-2" />
          Edit
        </Button>
      </div>

      {/* Workspaces section */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <div>
            <CardTitle>Workspaces / Entities</CardTitle>
            <CardDescription>Legal entities in this portfolio</CardDescription>
          </div>
          <Button onClick={openNewWorkspace} size="sm">
            <Plus className="h-4 w-4 mr-2" />
            Add Workspace
          </Button>
        </CardHeader>
        <CardContent>
          {workspaces.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4">No workspaces yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Entity Type</TableHead>
                  <TableHead>State</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>PaperOS</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspaces.map((ws) => (
                  <TableRow key={ws.id}>
                    <TableCell className="font-medium">{ws.name}</TableCell>
                    <TableCell>{ws.entityType || '—'}</TableCell>
                    <TableCell>{ws.stateOfFormation || '—'}</TableCell>
                    <TableCell>
                      <span
                        className={cn(
                          'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium',
                          statusBadgeClass(ws.status)
                        )}
                      >
                        {ws.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      {ws.paperosWorkspaceUrl ? (
                        <a
                          href={ws.paperosWorkspaceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline text-sm"
                        >
                          Open <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right space-x-1">
                      <Button variant="ghost" size="icon" onClick={() => openEditWorkspace(ws)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setWsDeleteTarget(ws)}>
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

      {/* Navigation cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Link to={`/portfolios/${portfolioId}/relationships`}>
          <Card className="hover:shadow-card-hover transition-shadow cursor-pointer h-full">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <GitBranch className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-base">Relationship Map</CardTitle>
                  <CardDescription>Visualize entity ownership and control structure</CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        </Link>
        <Link to={`/portfolios/${portfolioId}/compliance`}>
          <Card className="hover:shadow-card-hover transition-shadow cursor-pointer h-full">
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center">
                  <ShieldCheck className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-base">Compliance Monitor</CardTitle>
                  <CardDescription>Track state registrations and regulatory filings</CardDescription>
                </div>
              </div>
            </CardHeader>
          </Card>
        </Link>
      </div>

      {/* Edit Portfolio dialog */}
      <Dialog open={editPortfolioOpen} onOpenChange={setEditPortfolioOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Portfolio</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="ep-name">Name</Label>
              <Input
                id="ep-name"
                value={portfolioForm.name}
                onChange={(e) => setPortfolioForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ep-desc">Description</Label>
              <Textarea
                id="ep-desc"
                value={portfolioForm.description}
                onChange={(e) => setPortfolioForm((f) => ({ ...f, description: e.target.value }))}
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditPortfolioOpen(false)}>Cancel</Button>
            <Button onClick={savePortfolio}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Workspace dialog */}
      <Dialog open={wsDialogOpen} onOpenChange={setWsDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{wsEditTarget ? 'Edit Workspace' : 'Add Workspace'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="ws-name">Name</Label>
              <Input
                id="ws-name"
                value={wsForm.name}
                onChange={(e) => setWsForm((f) => ({ ...f, name: e.target.value }))}
                placeholder="Acme LLC"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Entity Type</Label>
                <Select
                  value={wsForm.entityType}
                  onValueChange={(v) => setWsForm((f) => ({ ...f, entityType: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ENTITY_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ws-state">State of Formation</Label>
                <Input
                  id="ws-state"
                  value={wsForm.stateOfFormation}
                  onChange={(e) => setWsForm((f) => ({ ...f, stateOfFormation: e.target.value }))}
                  placeholder="DE"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={wsForm.status}
                onValueChange={(v) => setWsForm((f) => ({ ...f, status: v }))}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ws-pid">PaperOS Workspace ID (optional)</Label>
              <Input
                id="ws-pid"
                value={wsForm.paperosWorkspaceId}
                onChange={(e) => setWsForm((f) => ({ ...f, paperosWorkspaceId: e.target.value }))}
                placeholder="ws_abc123"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ws-purl">PaperOS Workspace URL (optional)</Label>
              <Input
                id="ws-purl"
                value={wsForm.paperosWorkspaceUrl}
                onChange={(e) => setWsForm((f) => ({ ...f, paperosWorkspaceUrl: e.target.value }))}
                placeholder="https://app.paperos.com/..."
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="ws-notes">Notes (optional)</Label>
              <Textarea
                id="ws-notes"
                value={wsForm.notes}
                onChange={(e) => setWsForm((f) => ({ ...f, notes: e.target.value }))}
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setWsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveWorkspace} disabled={wsSaving}>
              {wsSaving ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete workspace confirmation */}
      <AlertDialog open={!!wsDeleteTarget} onOpenChange={(open) => !open && setWsDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Workspace</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{wsDeleteTarget?.name}</strong>? All
              registrations and filings for this entity will also be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteWorkspace}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
