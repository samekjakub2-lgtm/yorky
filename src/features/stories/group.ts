/** Jeden riadok z RPC nearby_stories (iba polia, ktoré UI potrebuje). */
export type StoryRow = {
  story_id: string;
  user_id: string;
  display_name: string;
  age: number | null;
  avatar_path: string | null;
  is_verified: boolean | null;
  distance_bucket_km: number | null;
  photo_path: string;
  caption: string | null;
  seen: boolean | null;
  is_mine: boolean | null;
};

export type Story = { id: string; photoPath: string; caption: string | null; seen: boolean };

export type StoryAuthor = {
  userId: string;
  displayName: string;
  age: number | null;
  avatarPath: string | null;
  isVerified: boolean;
  distanceBucketKm: number | null;
  isMine: boolean;
  allSeen: boolean;
  stories: Story[];
};

/**
 * Zoskupí riadky podľa autora v poradí zo servera (moje, nepozreté, podľa pásma).
 * Príbehy autora ostávajú od najstaršieho.
 */
export function groupStories(rows: readonly StoryRow[]): StoryAuthor[] {
  const byAuthor = new Map<string, StoryAuthor>();
  for (const row of rows) {
    let author = byAuthor.get(row.user_id);
    if (!author) {
      author = {
        userId: row.user_id,
        displayName: row.display_name,
        age: row.age,
        avatarPath: row.avatar_path,
        isVerified: !!row.is_verified,
        distanceBucketKm: row.distance_bucket_km,
        isMine: !!row.is_mine,
        allSeen: true,
        stories: [],
      };
      byAuthor.set(row.user_id, author);
    }
    const seen = !!row.seen;
    author.stories.push({
      id: row.story_id,
      photoPath: row.photo_path,
      caption: row.caption,
      seen,
    });
    if (!seen) author.allSeen = false;
  }
  return [...byAuthor.values()];
}

/** Prvý nepozretý príbeh autora (inak prvý) – tam prehrávač začne. */
export function firstUnseenIndex(author: StoryAuthor): number {
  const index = author.stories.findIndex((s) => !s.seen);
  return index === -1 ? 0 : index;
}

export type StoryPosition = { author: number; story: number };

/** Ďalší príbeh: v rámci autora, potom prvý nepozretý ďalšieho autora; null = koniec. */
export function nextPosition(
  authors: readonly StoryAuthor[],
  position: StoryPosition,
): StoryPosition | null {
  const current = authors[position.author];
  if (!current) return null;
  if (position.story + 1 < current.stories.length) {
    return { author: position.author, story: position.story + 1 };
  }
  const nextAuthor = authors[position.author + 1];
  return nextAuthor ? { author: position.author + 1, story: firstUnseenIndex(nextAuthor) } : null;
}

/** Predchádzajúci príbeh: v rámci autora, potom posledný príbeh predchádzajúceho autora. */
export function previousPosition(
  authors: readonly StoryAuthor[],
  position: StoryPosition,
): StoryPosition | null {
  if (position.story > 0) return { author: position.author, story: position.story - 1 };
  const previous = authors[position.author - 1];
  return previous ? { author: position.author - 1, story: previous.stories.length - 1 } : null;
}
