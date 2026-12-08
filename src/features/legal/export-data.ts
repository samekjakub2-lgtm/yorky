/**
 * Skladanie exportu osobných údajov (čl. 15 a 20 GDPR) – čistá logika bez I/O,
 * aby sa dala testovať. Načítanie dát rieši `export.ts`.
 *
 * Zásady (schválené 2026-11-30):
 * - iné osoby uvádzame iba menom z profilu, bez ich ID,
 * - fotky iba tie, ktoré nahral sám používateľ (profilové, odoslané v chate, súkromné albumy),
 * - žiadne súradnice polohy, žiadne kľúče push odberov.
 */

export type ExportMessageRow = {
  sender_id: string;
  body: string | null;
  photo_path: string | null;
  album_id?: string | null;
  album_revoked_at?: string | null;
  view_once?: boolean;
  deleted_at?: string | null;
  created_at: string;
  read_at: string | null;
};

export type ExportConversation = {
  with_display_name: string;
  /** Chat mám v archíve (platí iba pre mňa). */
  archived?: boolean;
  messages: ExportMessageRow[];
};

/**
 * Moja odoslaná správa z časti chatu, ktorú som si zmazal – u druhej strany je stále uložená
 * (RPC export_cleared_sent_messages). conversation_id slúži iba na zoskupenie, do exportu nejde.
 */
export type ExportDeletedChatMessage = {
  conversation_id: string;
  with_display_name: string;
  cleared_at: string;
  created_at: string;
  body: string | null;
  has_photo: boolean;
  has_voice: boolean;
  deleted_at: string | null;
};

export type ExportPhoto = { storage_path: string; position: number; created_at: string };

/** Vlastný súkromný album: fotky (súbory do ZIP) a komu som dal prístup (iba meno). */
export type ExportAlbum = {
  title: string;
  created_at: string;
  photos: ExportPhoto[];
  grants: { display_name: string; granted_at: string; expires_at: string | null }[];
};

export type ExportSource = {
  userId: string;
  generatedAt: string;
  account: { email: string | null; created_at: string };
  profile: Record<string, unknown> | null;
  profilePhotos: ExportPhoto[];
  consents: { kind: string; version: string; created_at: string }[];
  likesSent: { created_at: string }[];
  /** Preskočené profily v Kartách – iba čas, bez ID druhej strany (údaj o tretej osobe). */
  profilePasses?: { created_at: string; expires_at: string }[];
  matches: { display_name: string; matched_at: string }[];
  blocks: { created_at: string }[];
  reports: { reason: string; details: string | null; created_at: string; status: string }[];
  entitlement: Record<string, unknown> | null;
  /** Ručné prémium od admina (koniec, správa pre mňa) – bez interného dôvodu a admina. */
  premiumGrant?: { expires_at: string | null; admin_message: string | null } | null;
  subscriptions: Record<string, unknown>[];
  pushSubscriptions: { created_at: string }[];
  conversations: ExportConversation[];
  deletedChatMessages?: ExportDeletedChatMessage[];
  /** Moje súkromné albumy. */
  albums?: ExportAlbum[];
  /** Prístupy k cudzím albumom, ktoré som dostal (bez mena a fotiek vlastníka). */
  albumAccessReceived?: { granted_at: string; expires_at: string | null }[];
  /**
   * Žiadosti o overenie profilu (gesto, stav, dôvod zamietnutia). Selfie sa neexportuje – po
   * rozhodnutí neexistuje a čakajúcu žiadosť môže používateľ zrušiť.
   */
  verificationRequests?: {
    gesture_code: string;
    status: string;
    created_at: string;
    reviewed_at: string | null;
    rejection_code: string | null;
    rejection_reason: string | null;
  }[];
  /** Moje aktívne príbehy (24 h) – fotka, text, časy a iba POČET zobrazení (nie kto). */
  stories?: {
    photo_path: string;
    caption: string | null;
    created_at: string;
    hours_left: number;
    view_count: number;
  }[];
  /** Výstup RPC export_my_engagement (žmurknutia, moje návštevy, počet návštev môjho profilu). */
  engagement: unknown;
};

/** Súbor, ktorý treba do ZIP stiahnuť zo Storage. */
export type ExportFile = {
  bucket: 'profile-photos' | 'chat-photos' | 'album-photos' | 'stories';
  path: string;
  zipName: string;
};

function extension(path: string): string {
  const match = /\.(jpe?g|webp)$/i.exec(path);
  return match ? match[1].toLowerCase() : 'jpg';
}

/** Interné ID nepatria do exportu – druhú stranu identifikuje meno. */
const PROFILE_OMIT = new Set(['id']);

export function assembleExport(source: ExportSource): { json: unknown; files: ExportFile[] } {
  const files: ExportFile[] = [];

  const profilePhotos = [...source.profilePhotos]
    .sort((a, b) => a.position - b.position)
    .map((photo, index) => {
      const zipName = `photos/profile/${index + 1}.${extension(photo.storage_path)}`;
      files.push({ bucket: 'profile-photos', path: photo.storage_path, zipName });
      return { file: zipName, position: photo.position, uploaded_at: photo.created_at };
    });

  let chatPhotoIndex = 0;
  const conversations = source.conversations.map((conversation) => ({
    with: conversation.with_display_name,
    ...(conversation.archived ? { archived: true } : {}),
    messages: conversation.messages.map((m) => {
      const fromMe = m.sender_id === source.userId;
      let photo: string | null = null;
      if (m.photo_path) {
        if (fromMe) {
          chatPhotoIndex += 1;
          photo = `photos/chat/${chatPhotoIndex}.${extension(m.photo_path)}`;
          files.push({ bucket: 'chat-photos', path: m.photo_path, zipName: photo });
        } else {
          photo = 'not_included';
        }
      }
      return {
        from: fromMe ? 'me' : 'them',
        text: m.body,
        photo,
        ...(m.view_once ? { view_once: true } : {}),
        ...(m.deleted_at ? { deleted_for_both_at: m.deleted_at } : {}),
        ...(m.album_id || m.album_revoked_at
          ? { private_album_card: { access_revoked: Boolean(m.album_revoked_at || !m.album_id) } }
          : {}),
        sent_at: m.created_at,
        read_at: m.read_at,
      };
    }),
  }));

  // Chaty, ktoré som si zmazal: iba moje odoslané správy, ktoré má druhá strana stále uložené.
  // Súbory sa nepribaľujú (po zmazaní ich už nepodpíšem) – iba druh prílohy.
  const deletedChats = new Map<
    string,
    { with: string; deleted_for_me_at: string; my_sent_messages: unknown[] }
  >();
  for (const m of source.deletedChatMessages ?? []) {
    const chat = deletedChats.get(m.conversation_id) ?? {
      with: m.with_display_name,
      deleted_for_me_at: m.cleared_at,
      my_sent_messages: [],
    };
    chat.my_sent_messages.push({
      text: m.body,
      ...(m.has_photo ? { photo: 'not_included' } : {}),
      ...(m.has_voice ? { voice: 'not_included' } : {}),
      ...(m.deleted_at ? { deleted_for_both_at: m.deleted_at } : {}),
      sent_at: m.created_at,
    });
    deletedChats.set(m.conversation_id, chat);
  }

  const albums = (source.albums ?? []).map((album, albumIndex) => ({
    title: album.title,
    created_at: album.created_at,
    photos: [...album.photos]
      .sort((a, b) => a.position - b.position)
      .map((photo, index) => {
        const zipName = `photos/albums/${albumIndex + 1}/${index + 1}.${extension(photo.storage_path)}`;
        files.push({ bucket: 'album-photos', path: photo.storage_path, zipName });
        return { file: zipName, uploaded_at: photo.created_at };
      }),
    access_granted_to: album.grants.map((g) => ({
      with: g.display_name,
      granted_at: g.granted_at,
      expires_at: g.expires_at,
    })),
  }));

  const stories = (source.stories ?? []).map((story, index) => {
    const zipName = `photos/stories/${index + 1}.${extension(story.photo_path)}`;
    files.push({ bucket: 'stories', path: story.photo_path, zipName });
    return {
      file: zipName,
      caption: story.caption,
      created_at: story.created_at,
      hours_left: story.hours_left,
      view_count: story.view_count,
    };
  });

  const profile = source.profile
    ? Object.fromEntries(Object.entries(source.profile).filter(([key]) => !PROFILE_OMIT.has(key)))
    : null;

  const json = {
    format: 'yorky-data-export',
    version: 1,
    generated_at: source.generatedAt,
    account: source.account,
    profile,
    profile_photos: profilePhotos,
    location: {
      note: 'Only a location rounded to a ~500 m grid is stored on the server; coordinates are never exported or shown to anyone.',
    },
    consents: source.consents,
    likes_sent: source.likesSent,
    profile_passes: source.profilePasses ?? [],
    matches: source.matches.map((m) => ({ with: m.display_name, matched_at: m.matched_at })),
    blocks: source.blocks,
    reports_sent: source.reports,
    premium: {
      entitlement: source.entitlement,
      subscriptions: source.subscriptions,
      manual_grant: source.premiumGrant ?? null,
    },
    push_subscriptions: source.pushSubscriptions,
    conversations,
    deleted_chats: [...deletedChats.values()],
    private_albums: albums,
    private_album_access_received: source.albumAccessReceived ?? [],
    verification_requests: source.verificationRequests ?? [],
    // Príbehy po 24 h natrvalo zmiznú – v exporte sú iba aktívne; kto si ich pozrel, sa neexportuje.
    stories,
    // Žmurknutia (odoslané aj prijaté, druhá strana iba menom), návštevy cudzích profilov
    // a iba POČET návštev môjho profilu (kto si ho pozrel, je údaj o tretej osobe).
    engagement: source.engagement ?? null,
  };

  return { json, files };
}
