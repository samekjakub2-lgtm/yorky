import { ScreenBackdrop } from '@/components/screen-backdrop';
import { DiscoverView } from '@/features/discovery/discover-view';

export default function DiscoverPage() {
  return (
    <>
      <ScreenBackdrop variant="nearby" />
      <DiscoverView />
    </>
  );
}
