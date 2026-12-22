'use client';

/**
 * Publish, with a note on what changed (brain task f06dfc45, phase 2): the
 * note is the version's line in the app's History. Optional: Enter publishes
 * with none.
 */
import { useState } from 'react';
import { GitCommitHorizontal } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import { Field, FieldGroup, FieldLabel } from '@mantle/web-ui/ui/field';
import { Input } from '@mantle/web-ui/ui/input';

export function AppPublishDialog({
  open,
  onOpenChange,
  onPublish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The dialog is closed by then: the build's errors show on the screen. */
  onPublish: (note: string | null) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <PublishForm
          onPublish={(note) => {
            onOpenChange(false);
            onPublish(note);
          }}
        />
      ) : null}
    </Dialog>
  );
}

function PublishForm({ onPublish }: { onPublish: (note: string | null) => void }) {
  const [note, setNote] = useState('');
  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Publish the draft</DialogTitle>
        <DialogDescription>
          It is built, then it becomes the live app for everyone who uses it.
        </DialogDescription>
      </DialogHeader>
      <form
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          onPublish(note.trim() || null);
        }}
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="publish-note">What changed? (optional)</FieldLabel>
            <Input
              id="publish-note"
              value={note}
              maxLength={500}
              onChange={(ev) => setNote(ev.target.value)}
              placeholder="Sort devices by panel"
              autoFocus
            />
          </Field>
          <div className="flex justify-end">
            <Button type="submit">
              <GitCommitHorizontal />
              Publish
            </Button>
          </div>
        </FieldGroup>
      </form>
    </DialogContent>
  );
}
