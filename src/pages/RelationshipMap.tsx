import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Trash2, X } from 'lucide-react';
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { api } from '../store/api';
import type { Workspace, EntityRelationship } from '../types';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

function genId() {
  return crypto.randomUUID();
}

const REL_TYPES = [
  'Subsidiary',
  'Parent',
  'Affiliate',
  'Manager',
  'Member',
  'Trustee',
  'Beneficiary',
  'Other',
] as const;

interface RelForm {
  fromWorkspaceId: string;
  toWorkspaceId: string;
  relationshipType: string;
  ownershipPct: string;
  notes: string;
}

const emptyRelForm: RelForm = {
  fromWorkspaceId: '',
  toWorkspaceId: '',
  relationshipType: 'Subsidiary',
  ownershipPct: '',
  notes: '',
};

function buildNodes(workspaces: Workspace[]): Node[] {
  return workspaces.map((ws, i) => ({
    id: ws.id,
    position: { x: i * 250, y: 150 },
    data: { label: `${ws.name}\n${ws.entityType || ''}` },
    style: {
      background: 'hsl(var(--card))',
      border: '1px solid hsl(var(--border))',
      borderRadius: '8px',
      padding: '10px 14px',
      fontSize: '13px',
      fontFamily: 'Inter, system-ui, sans-serif',
      whiteSpace: 'pre-line',
      minWidth: 120,
    },
  }));
}

function buildEdges(relationships: EntityRelationship[]): Edge[] {
  return relationships.map((r) => ({
    id: r.id,
    source: r.fromWorkspaceId,
    target: r.toWorkspaceId,
    label: r.ownershipPct != null
      ? `${r.relationshipType} (${r.ownershipPct}%)`
      : r.relationshipType,
    labelStyle: { fontSize: 11 },
    style: { stroke: 'hsl(var(--primary))' },
    data: r,
  }));
}

export default function RelationshipMap() {
  const { portfolioId } = useParams<{ portfolioId: string }>();
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [relationships, setRelationships] = useState<EntityRelationship[]>([]);
  const [portfolioName, setPortfolioName] = useState('');
  const [loading, setLoading] = useState(true);

  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);

  const [panelMode, setPanelMode] = useState<'add' | 'edit' | null>(null);
  const [relForm, setRelForm] = useState<RelForm>(emptyRelForm);
  const [editTarget, setEditTarget] = useState<EntityRelationship | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (portfolioId) load();
  }, [portfolioId]);

  async function load() {
    try {
      const [portfolios, wss, rels] = await Promise.all([
        api.portfolios.list(),
        api.workspaces.list(portfolioId!),
        api.relationships.list(portfolioId!),
      ]);
      const p = portfolios.find((x) => x.id === portfolioId);
      setPortfolioName(p?.name ?? '');
      setWorkspaces(wss);
      setRelationships(rels);
      setNodes(buildNodes(wss));
      setEdges(buildEdges(rels));
    } catch (e: any) {
      toast.error('Failed to load: ' + e.message);
    } finally {
      setLoading(false);
    }
  }

  const onEdgeClick = useCallback(
    (_: React.MouseEvent, edge: Edge) => {
      const rel = relationships.find((r) => r.id === edge.id);
      if (!rel) return;
      setEditTarget(rel);
      setRelForm({
        fromWorkspaceId: rel.fromWorkspaceId,
        toWorkspaceId: rel.toWorkspaceId,
        relationshipType: rel.relationshipType,
        ownershipPct: rel.ownershipPct != null ? String(rel.ownershipPct) : '',
        notes: rel.notes,
      });
      setPanelMode('edit');
    },
    [relationships]
  );

  function openAddPanel() {
    setEditTarget(null);
    setRelForm(emptyRelForm);
    setPanelMode('add');
  }

  async function handleSave() {
    if (!relForm.fromWorkspaceId || !relForm.toWorkspaceId) {
      toast.error('Select both workspaces');
      return;
    }
    setSaving(true);
    try {
      const ownershipPct = relForm.ownershipPct !== '' ? parseFloat(relForm.ownershipPct) : null;
      const payload: Partial<EntityRelationship> = {
        fromWorkspaceId: relForm.fromWorkspaceId,
        toWorkspaceId: relForm.toWorkspaceId,
        relationshipType: relForm.relationshipType,
        ownershipPct,
        notes: relForm.notes,
        portfolioId: portfolioId!,
      };
      if (editTarget) {
        const updated = await api.relationships.update(portfolioId!, editTarget.id, payload);
        const newRels = relationships.map((r) => (r.id === updated.id ? updated : r));
        setRelationships(newRels);
        setEdges(buildEdges(newRels));
        toast.success('Relationship updated');
      } else {
        const created = await api.relationships.create(portfolioId!, { ...payload, id: genId() });
        const newRels = [...relationships, created];
        setRelationships(newRels);
        setEdges(buildEdges(newRels));
        toast.success('Relationship added');
      }
      setPanelMode(null);
    } catch (e: any) {
      toast.error('Save failed: ' + e.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!editTarget) return;
    try {
      await api.relationships.delete(portfolioId!, editTarget.id);
      const newRels = relationships.filter((r) => r.id !== editTarget.id);
      setRelationships(newRels);
      setEdges(buildEdges(newRels));
      setPanelMode(null);
      toast.success('Relationship deleted');
    } catch (e: any) {
      toast.error('Delete failed: ' + e.message);
    }
  }

  if (loading) {
    return <p className="text-muted-foreground text-sm">Loading…</p>;
  }

  return (
    <div className="space-y-4 h-full">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          <Link to="/" className="hover:underline">Portfolios</Link>
          {' / '}
          <Link to={`/portfolios/${portfolioId}`} className="hover:underline">{portfolioName}</Link>
          {' / Relationship Map'}
        </p>
        <Button size="sm" onClick={openAddPanel}>
          <Plus className="h-4 w-4 mr-2" />
          Add Relationship
        </Button>
      </div>

      <div className="flex gap-4" style={{ height: '70vh' }}>
        {/* Flow canvas */}
        <div className="flex-1 rounded-lg border border-border overflow-hidden">
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onEdgeClick={onEdgeClick}
            fitView
          >
            <Background />
            <Controls />
            <MiniMap />
          </ReactFlow>
        </div>

        {/* Side panel */}
        {panelMode && (
          <Card className="w-80 shrink-0 overflow-y-auto">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">
                {panelMode === 'add' ? 'Add Relationship' : 'Edit Relationship'}
              </CardTitle>
              <Button variant="ghost" size="icon" onClick={() => setPanelMode(null)}>
                <X className="h-4 w-4" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>From</Label>
                <Select
                  value={relForm.fromWorkspaceId}
                  onValueChange={(v) => setRelForm((f) => ({ ...f, fromWorkspaceId: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select workspace" />
                  </SelectTrigger>
                  <SelectContent>
                    {workspaces.map((ws) => (
                      <SelectItem key={ws.id} value={ws.id}>{ws.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>To</Label>
                <Select
                  value={relForm.toWorkspaceId}
                  onValueChange={(v) => setRelForm((f) => ({ ...f, toWorkspaceId: v }))}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select workspace" />
                  </SelectTrigger>
                  <SelectContent>
                    {workspaces.map((ws) => (
                      <SelectItem key={ws.id} value={ws.id}>{ws.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Relationship Type</Label>
                <Select
                  value={relForm.relationshipType}
                  onValueChange={(v) => setRelForm((f) => ({ ...f, relationshipType: v }))}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {REL_TYPES.map((t) => (
                      <SelectItem key={t} value={t}>{t}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="rel-pct">Ownership % (optional)</Label>
                <Input
                  id="rel-pct"
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={relForm.ownershipPct}
                  onChange={(e) => setRelForm((f) => ({ ...f, ownershipPct: e.target.value }))}
                  placeholder="e.g. 51"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="rel-notes">Notes (optional)</Label>
                <Textarea
                  id="rel-notes"
                  value={relForm.notes}
                  onChange={(e) => setRelForm((f) => ({ ...f, notes: e.target.value }))}
                  rows={2}
                />
              </div>
              <div className="flex gap-2 pt-2">
                <Button className="flex-1" onClick={handleSave} disabled={saving}>
                  {saving ? 'Saving…' : 'Save'}
                </Button>
                {panelMode === 'edit' && (
                  <Button variant="destructive" size="icon" onClick={handleDelete}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
