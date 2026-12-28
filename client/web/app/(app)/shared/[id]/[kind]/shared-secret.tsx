import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { ApiError, apiSend } from '@mantle/web-ui/api-fetch';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { useToast } from '@mantle/web-ui/ui/toast';
import { SecretValue, type SecretPayload } from '@/app/(app)/secrets/secret-value';
import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedRevealUrl, sharedSecretOf } from '@/lib/shared-boxes';
import type { ItemProps } from './shared-item';
import { SharedReadState } from './shared-parts';

/**
 * One shared secret: what it is for, and its value once the person presses
 * Reveal. Its box answers each reveal and logs it first; the value is in this
 * component's state only, as on the Secrets screen (secret-detail.tsx).
 */
export function SecretItem({ at, box, id }: ItemProps) {
  const toast = useToast();
  const query = useQuery(sharedQuery<unknown>(at, 'node_read', { node_id: id }));
  const [revealed, setRevealed] = useState<SecretPayload | null>(null);
  const [loading, setLoading] = useState(false);
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  const secret = sharedSecretOf(query.data);

  const reveal = async () => {
    setLoading(true);
    try {
      const { payload } = await apiSend<{ payload: SecretPayload }>(
        sharedRevealUrl(at, id),
        'POST',
      );
      setRevealed(payload);
    } catch (err) {
      // Fixed words, this box's own or these: never text of the other box.
      toast.error(err instanceof ApiError ? err.message : 'Could not reveal this secret.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader
        section="Secrets"
        visual={<KeyRound className="size-4" aria-hidden />}
        title={secret.title || 'Untitled secret'}
        badges={
          secret.kind ? <HeaderPill title="The kind of secret">{secret.kind}</HeaderPill> : null
        }
        info={{
          tags: secret.tags,
          rows: secret.updatedAt
            ? [{ label: 'Updated', value: formatDateTime(secret.updatedAt) }]
            : [],
        }}
        infoLabel="About this secret"
      />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto scrollbar-thin p-4 md:p-6">
        {secret.description && <p className="whitespace-pre-wrap text-sm">{secret.description}</p>}
        <SecretValue
          fieldCount={secret.fieldCount}
          hasNote={secret.hasNote}
          revealed={revealed}
          loading={loading}
          onReveal={() => void reveal()}
          onHide={() => setRevealed(null)}
        />
        <p className="text-xs text-muted-foreground">
          {box.name} logs each reveal with your name. The value is not kept on this memory core.
        </p>
      </div>
    </div>
  );
}
