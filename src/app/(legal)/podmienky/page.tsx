import { LEGAL_PATHS, TERMS_VERSION } from '@/config/legal';
import { LegalDocument } from '@/features/legal/legal-document';
import { legalMetadata } from '@/features/legal/metadata';

export const generateMetadata = () => legalMetadata('legalTerms', LEGAL_PATHS.terms);

/** Všeobecné obchodné podmienky (VOP). */
export default function TermsPage() {
  return <LegalDocument namespace="legalTerms" version={TERMS_VERSION} />;
}
