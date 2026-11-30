import { LEGAL_PATHS, PRIVACY_VERSION } from '@/config/legal';
import { LegalDocument } from '@/features/legal/legal-document';
import { ProcessorsTable } from '@/features/legal/processors-table';
import { legalMetadata } from '@/features/legal/metadata';

export const generateMetadata = () => legalMetadata('legalPrivacy', LEGAL_PATHS.privacy);

/** Zásady ochrany osobných údajov (GDPR). */
export default function PrivacyPage() {
  return (
    <LegalDocument
      namespace="legalPrivacy"
      version={PRIVACY_VERSION}
      after={{ recipients: <ProcessorsTable /> }}
    />
  );
}
