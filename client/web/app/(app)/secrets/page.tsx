'use client';

import { SetPageTitle } from '@/components/layout/page-title';
import { SecretsClient } from './secrets-client';

/**
 * Secrets: data-free. SecretsClient shows the secrets tree, which reads the
 * secret metadata from the brain. Secret values are never listed: reveal is
 * a separate endpoint.
 */
export default function SecretsPage() {
  return (
    <>
      <SetPageTitle title="Secrets" />
      <SecretsClient />
    </>
  );
}
