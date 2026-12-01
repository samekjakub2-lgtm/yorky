import { GuideIndexView } from '@/features/guide/guide-index-view';
import { guideIndexMetadata } from '@/features/guide/metadata';

export const generateMetadata = () => guideIndexMetadata('sk');

export default function GuidePage() {
  return <GuideIndexView locale="sk" />;
}
