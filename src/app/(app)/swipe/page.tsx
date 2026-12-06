import { ScreenBackdrop } from '@/components/screen-backdrop';
import { SwipeView } from '@/features/swipe/swipe-view';

export default function SwipePage() {
  return (
    <>
      <ScreenBackdrop variant="swipe" />
      <SwipeView />
    </>
  );
}
