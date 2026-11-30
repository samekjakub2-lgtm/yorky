import { LEGAL_PATHS } from '@/config/legal';
import { LegalDocument } from '@/features/legal/legal-document';
import { legalMetadata } from '@/features/legal/metadata';

export const generateMetadata = () => legalMetadata('legalContact', LEGAL_PATHS.contact);

/** Prevádzkovateľ, podpora a kontaktné miesto podľa DSA. */
export default function ContactPage() {
  return <LegalDocument namespace="legalContact" />;
}
