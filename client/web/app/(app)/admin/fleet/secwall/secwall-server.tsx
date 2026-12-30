'use client';

import { useState } from 'react';
import { BrickWall, ExternalLink } from 'lucide-react';
import { apiSend } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@mantle/web-ui/ui/field';
import { Input } from '@mantle/web-ui/ui/input';
import { SecretInput } from '@mantle/web-ui/ui/secret-input';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { useToast } from '@mantle/web-ui/ui/toast';
import { problemText, SECWALL_GUIDE, secwallOrigin, type FleetSecwall } from '@/lib/fleet-secwall';
import { Callout, DetailPane, Part, Pill } from '../cc-kit';
import { refusalText } from '../fleet-section';
import { ConfirmSend } from '../fleet-writes';

/**
 * The company's secwall server: what it is and how to start (none yet), its
 * address and read key, and the way to disconnect it. Both are one entry of
 * the brain's key vault, so they are saved and removed as every key is. The
 * key is typed again with a new address: it is never sent to another one.
 */
export function SecwallServer({ data, onChanged }: { data: FleetSecwall; onChanged: () => void }) {
  const toast = useToast();
  const [address, setAddress] = useState(data.address ?? '');
  const [key, setKey] = useState('');
  // Bumped by a save: the next key starts hidden again.
  const [fieldKey, setFieldKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState(false);
  const origin = secwallOrigin(address);
  const set = data.keyId !== null;
  const problem = data.problem && problemText(data.problem);

  const act = async (send: () => Promise<unknown>, done: string, failed: string) => {
    setPending(true);
    try {
      await send();
      toast.success(done);
      setKey('');
      setFieldKey((k) => k + 1);
      onChanged();
    } catch (err) {
      toast.error(refusalText(err, failed));
    } finally {
      setPending(false);
      setRemoving(false);
    }
  };

  return (
    <DetailPane
      icon={<BrickWall />}
      title="Secwall server"
      pill={
        !set ? undefined : problem ? (
          <Pill tone="bad">Not connected</Pill>
        ) : (
          <Pill tone="ok">Connected</Pill>
        )
      }
      actions={
        set ? (
          <Button size="sm" variant="ghost" disabled={pending} onClick={() => setRemoving(true)}>
            Disconnect
          </Button>
        ) : undefined
      }
    >
      {problem && (
        <Callout tone="bad" title={problem.title}>
          {problem.text}
        </Callout>
      )}
      {!set && (
        <Part
          title="See what your boxes refuse"
          description="Secwall is a small server of your own behind the edge guard of your boxes."
          action={
            <Button asChild size="sm" variant="outline">
              <a href={SECWALL_GUIDE} target="_blank" rel="noreferrer">
                Open the guide <ExternalLink />
              </a>
            </Button>
          }
        >
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Set up the server, as the guide says.</li>
            <li>
              Make a key on it for each box. Name the box as it is named here: its label or its host
              name.
            </li>
            <li>Type the server&apos;s address and its read key below.</li>
          </ol>
        </Part>
      )}
      <Part title={set ? 'Address and read key' : 'Connect the server'}>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!origin || !key.trim()) return;
            setAddress(origin);
            void act(
              () =>
                apiSend('/api/keys', 'POST', {
                  name: 'secwall',
                  kind: 'token',
                  value: key.trim(),
                  target: [origin],
                }),
              'Saved. Asking secwall now.',
              'Could not save the secwall server.',
            );
          }}
        >
          <FieldGroup>
            <Field data-invalid={address !== '' && !origin}>
              <FieldLabel htmlFor="secwall-address">Address</FieldLabel>
              <Input
                id="secwall-address"
                value={address}
                maxLength={300}
                placeholder="https://secwall.example.com"
                aria-invalid={address !== '' && !origin}
                onChange={(e) => setAddress(e.target.value)}
              />
              {address !== '' && !origin && <FieldError>Type an https address.</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="secwall-key">Read key</FieldLabel>
              <SecretInput
                id="secwall-key"
                noun="key"
                // Not `off`: a browser may fill the Admin's own password here.
                autoComplete="new-password"
                data-1p-ignore
                data-lpignore="true"
                data-bwignore
                key={fieldKey}
                value={key}
                maxLength={8192}
                onChange={(e) => setKey(e.target.value)}
              />
              <FieldDescription>
                REGISTER_READ_KEY from the server&apos;s .env, or a key of REGISTER_SCOPED_KEYS that
                shows only the boxes you name. It is kept in the key vault as secwall and never
                shown again.
              </FieldDescription>
            </Field>
            <div className="flex justify-end border-t border-border pt-4">
              <SubmitButton pending={pending} disabled={!origin || !key.trim()}>
                {set ? 'Save server' : 'Connect server'}
              </SubmitButton>
            </div>
          </FieldGroup>
        </form>
      </Part>
      <ConfirmSend
        open={removing}
        pending={pending}
        title="Disconnect the secwall server?"
        action="Disconnect"
        onCancel={() => setRemoving(false)}
        onConfirm={() =>
          void act(
            () => apiSend(`/api/keys/${data.keyId}`, 'DELETE'),
            'Disconnected.',
            'Could not disconnect the server.',
          )
        }
      >
        This Control Center forgets its address and read key. The server and the boxes keep working
        as they do now.
      </ConfirmSend>
    </DetailPane>
  );
}
