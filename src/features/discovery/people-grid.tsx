'use client';

import { useUsersWithAlbums } from '@/features/albums/api';
import { ProfileTile } from '@/features/discovery/profile-tile';
import type { useTileActions } from '@/features/discovery/tile-actions';
import { useStatusLabel } from '@/features/status/status-label';
import type { Database } from '@/types/database';

type Person = Database['public']['Functions']['discover_nearby']['Returns'][number];

/** Mriežka dlaždíc – rovnaká pre ľudí v okolí aj pre sekciu „Ďalej od teba“. */
export function PeopleGrid({
  people,
  photoUrls,
  actions,
  onQuickActions,
}: {
  people: readonly Person[];
  photoUrls: ReadonlyMap<string, string> | undefined;
  actions: ReturnType<typeof useTileActions>;
  onQuickActions: (person: { id: string; displayName: string }) => void;
}) {
  const statusLabel = useStatusLabel();
  // Odznak zámku – iba áno/nie pre ľudí na obrazovke (RPC users_with_albums).
  const withAlbums = useUsersWithAlbums(people.map((person) => person.id));

  return (
    <ul className="grid grid-cols-3 gap-2 md:gap-3 lg:grid-cols-4">
      {people.map((person) => (
        <li key={person.id}>
          <ProfileTile
            userId={person.id}
            displayName={person.display_name}
            age={person.age}
            distanceBucketKm={person.distance_bucket_km}
            isOnline={person.is_online}
            role={person.role}
            status={statusLabel(person.status_preset, person.status_text)}
            isVerified={person.is_verified}
            hasAlbum={withAlbums.data?.has(person.id) === true}
            lookingFor={person.looking_for ?? []}
            bioPreview={person.bio_preview}
            isNew={person.is_new}
            photoUrl={
              person.primary_photo_path ? photoUrls?.get(person.primary_photo_path) : undefined
            }
            onQuickActions={() =>
              onQuickActions({ id: person.id, displayName: person.display_name })
            }
            onWave={() => void actions.sendTap(person.id, 'wave')}
            onMessage={() => void actions.message(person.id)}
            actionPending={actions.isPending(person.id)}
          />
        </li>
      ))}
    </ul>
  );
}
