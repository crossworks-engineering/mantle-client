import { DocumentationClient } from './documentation-client';

/**
 * Docs landing: read docs from the left sidebar; this pane is the single place to
 * manage indexing — enable/disable a collection for the brain and add new ones.
 * Data-free: DocumentationClient fetches the collections + their formatted sync
 * times + first-doc links from GET /api/docs/collections, and mutates via
 * POST /api/docs/collections, PATCH /api/docs/collections/[id], and
 * POST /api/docs/collections/all.
 */
export default async function DocsLanding() {
  return (
    // Tucked left, not centred: this is a master-detail pane and the measure
    // belongs to `MasterDetail`'s panel, not to this page (§8).
    <div className="p-4 md:p-6">
      <p className="mb-4 text-sm text-muted-foreground">
        Turn a collection on so the assistant can search it.
      </p>
      <DocumentationClient />
    </div>
  );
}
