'use client';

import { useItemAddress } from '@/components/layout/use-item-address';
import { useZenMode } from '@/components/layout/zen-mode';
import { shareMarksOf } from '@/components/share/access-stack';
import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import YAML from 'yaml';
import { Plus } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import { FormulaEditor, type Draft } from './formula-editor';
import { FORMULA_TEMPLATES } from './formula-templates';
import { Button } from '@mantle/web-ui/ui/button';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { CoverageGap } from '@mantle/content-core/formula-spec';
import type { DimensionIssue } from '@mantle/content-core/formula-dimensions';
import type { TargetSignature } from '@mantle/content-core/formula-signature';
import { useSurfaceAssist } from '@/components/assistant/use-surface-assist';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { formulasAdapter } from '@/components/item-tree/kinds/simple';
import { treeKey } from '@/components/item-tree/tree-api';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { FormulaDetail, type FormulaRow } from './formula-detail';
import { play } from '@/lib/sounds/play';

type DetailResponse = {
  formula: FormulaRow;
  coverageGaps: CoverageGap[];
  dimensionIssues: DimensionIssue[];
  signature: TargetSignature[];
  specErrors?: string[];
};

/** Which editor is open, if any. `new` carries the chosen template's spec,
 *  and `in` the tree folder it goes in ("New formula inside"). */
/** A new formula's editor; an existing one edits at its address (`?edit=1`). */
type EditorState = { mode: 'new'; spec: Draft; in: TreeFolder | null } | null;

export function FormulasClient() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [editor, setEditor] = useState<EditorState>(null);
  const [picking, setPicking] = useState(false);
  const [pickIn, setPickIn] = useState<TreeFolder | null>(null);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('formulas', 'formula');
  const startNew = (folder: TreeFolder | null = null) => {
    setPickIn(folder);
    setPicking(true);
  };
  const [seeding, setSeeding] = useState(false);

  // The formula in the address (`/formulas/<id>`, `?edit=1` to edit); an old
  // `?id=` link moves there.
  const address = useItemAddress('formulas', 'id');
  const urlId = address.id;

  // The item tree of formulas and folders (docs/folder-tree.md).
  const [treeQuery, setTreeQuery] = useTreeSearch();

  // Selection lives in client state, NOT read back off the URL. `select` mirrors
  // it to the address bar with history.replaceState, which deliberately performs
  // no navigation — so `useSearchParams` would never observe the change and the
  // tree would not respond to a click. The URL param is therefore an entry point
  // (deep link, back/forward) rather than the source of truth.
  const [selectedId, setSelectedId] = useState<string | null>(urlId);
  // The tree row a formula was opened from: its share marks, for Access.
  const [openedRow, setOpenedRow] = useState<unknown>(null);
  const { zen } = useZenMode();
  useEffect(() => {
    if (urlId) setSelectedId(urlId);
  }, [urlId]);

  // The tree opens nothing by itself: a formula opens when you pick it.
  const activeId = selectedId;

  const detailQuery = useQuery({
    queryKey: ['formula', activeId],
    queryFn: () => apiFetch<DetailResponse>(`/api/formulas/${activeId}`),
    enabled: Boolean(activeId),
  });

  // Pin the open formula, named from the detail fetch.
  const activeTitle = detailQuery.data?.formula.title;
  useSurfaceAssist({
    node: activeId
      ? { id: activeId, kind: 'formula', label: activeTitle || 'Untitled formula' }
      : null,
  });

  function select(id: string) {
    setSelectedId(id);
    if (id !== address.id || address.editing) address.open(id);
  }

  function openTemplate(yaml: string) {
    // The templates are YAML because that is how a spec is authored; parse once
    // here so the editor only ever deals in the draft object.
    let spec: Draft = {};
    try {
      const parsed = YAML.parse(yaml);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) spec = parsed as Draft;
    } catch {
      spec = {};
    }
    setPicking(false);
    setEditor({ mode: 'new', spec, in: pickIn });
  }

  async function addSeedSet() {
    setSeeding(true);
    try {
      const res = await apiSend<{ created: string[] }>('/api/formulas/seed', 'POST');
      await queryClient.invalidateQueries({ queryKey: ['formulas'] });
      void queryClient.invalidateQueries({ queryKey: treeKey('formulas') });
      play('success');
      toast.success(
        res.created.length > 0
          ? `Added ${res.created.length} example formula${res.created.length === 1 ? '' : 's'}`
          : 'The examples are already here',
      );
    } catch (err) {
      play('danger');
      toast.error(err instanceof Error ? err.message : 'Could not add the examples');
    } finally {
      setSeeding(false);
    }
  }

  async function afterSave(id: string, folder: TreeFolder | null = null) {
    setEditor(null);
    if (folder) await fileNew(id, folder);
    await queryClient.invalidateQueries({ queryKey: ['formulas'] });
    await queryClient.invalidateQueries({ queryKey: ['formula'] });
    void queryClient.invalidateQueries({ queryKey: treeKey('formulas') });
    select(id);
  }

  const newButton = (
    <Button size="sm" onClick={() => startNew()}>
      <Plus />
      New
    </Button>
  );

  return (
    <>
      {/* Outside the panes on purpose: Radix portals the content to the body,
          so nesting the root in a resizable panel buys nothing and only makes
          the list markup harder to read. */}
      {fileConfirm}
      <Dialog open={picking} onOpenChange={setPicking}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{pickIn ? `New formula in “${pickIn.name}”` : 'New formula'}</DialogTitle>
            <DialogDescription>
              Start from a template. The annotated example carries teaching comments on every field
              — worth reading once even if you delete it after.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            {FORMULA_TEMPLATES.map((t) => (
              <RowButton
                key={t.key}
                onClick={() => openTemplate(t.yaml)}
                className="block w-full rounded-md border border-border bg-card p-3 text-left transition-colors hover:bg-muted/50"
              >
                <div className="text-sm font-medium text-foreground">{t.name}</div>
                <p className="mt-0.5 text-xs text-muted-foreground">{t.blurb}</p>
              </RowButton>
            ))}
          </div>
          {/* The worked examples, beside the templates, so they stay easy to
              find beside someone's own work. Idempotent server-side. */}
          <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
            <p className="text-xs text-muted-foreground">
              Or add the 5 worked examples — gas density, Reynolds, head loss, orifice flow, pump
              power.
            </p>
            <Button
              variant="ghost"
              size="sm"
              disabled={seeding}
              onClick={async () => {
                await addSeedSet();
                setPicking(false);
              }}
            >
              {seeding ? <Spinner /> : null}
              Add examples
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* `models` and `runs` keep 360px rather than being squeezed to the
          340px default; formulas does too. */}
      <MasterDetail
        id="formulas"
        defaultListSize="360px"
        listCollapsed={zen}
        list={
          // No private formulas, and delete lives in the detail pane: the
          // tree's own item menu is all a row needs.
          <aside className="flex h-full flex-col bg-muted/20">
            <ItemTree
              kind="formulas"
              adapter={formulasAdapter}
              selectedItemId={activeId}
              query={treeQuery}
              onQueryChange={setTreeQuery}
              searchPlaceholder="Search formulas and folders…"
              actions={newButton}
              newItemInFolder={{ label: 'formula', onCreate: (f) => startNew(f) }}
              onOpenItem={(item) => {
                setOpenedRow(item);
                select(item.id);
              }}
            />
          </aside>
        }
        detail={
          /* ── Right: detail ────────────────────────────────────── */
          // The editor sits in the detail pane too, the folders beside it
          // (phase 5): a new formula from its template, or the open one at
          // its edit address.
          editor?.mode === 'new' ? (
            <FormulaEditor
              initialSpec={editor.spec}
              initialTitle=""
              initialTags={[]}
              onSaved={(id) => afterSave(id, editor.in)}
              onCancel={() => setEditor(null)}
            />
          ) : address.editing && detailQuery.data ? (
            <FormulaEditor
              key={detailQuery.data.formula.id}
              formulaId={detailQuery.data.formula.id}
              initialSpec={detailQuery.data.formula.spec as unknown as Draft}
              initialTitle={detailQuery.data.formula.title}
              initialTags={detailQuery.data.formula.tags}
              onSaved={(id) => afterSave(id)}
              onCancel={() => address.open(detailQuery.data!.formula.id)}
            />
          ) : detailQuery.isLoading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner />
            </div>
          ) : detailQuery.data ? (
            <FormulaDetail
              // Remount per formula: the detail pane holds evaluator state
              // (chosen target, typed inputs, last result). Without this, switching
              // formulas would keep the previous one's inputs and show its result
              // under the new title — and the target id would name a target the
              // new spec may not even have.
              key={detailQuery.data.formula.id}
              formula={detailQuery.data.formula}
              shares={shareMarksOf(detailQuery.data.formula, openedRow)}
              coverageGaps={detailQuery.data.coverageGaps}
              dimensionIssues={detailQuery.data.dimensionIssues ?? []}
              signature={detailQuery.data.signature ?? []}
              specErrors={detailQuery.data.specErrors}
              onEdit={() => address.open(detailQuery.data!.formula.id, true)}
              onDeleted={async () => {
                setSelectedId(null);
                address.close();
                void queryClient.invalidateQueries({ queryKey: treeKey('formulas') });
                await queryClient.invalidateQueries({ queryKey: ['formulas'] });
              }}
            />
          ) : (
            <div className="flex h-full items-center justify-center">
              <p className="text-sm text-muted-foreground">Select a formula.</p>
            </div>
          )
        }
      />
    </>
  );
}
