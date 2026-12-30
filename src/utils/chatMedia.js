import { supabase } from '../lib/supabase';

export const CHAT_MEDIA_PREFIX = 'KONNET_CHAT_MEDIA::';
const MAX_CHAT_FILE_SIZE = 20 * 1024 * 1024;

const MIME_GROUPS = {
  image: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/webm'],
  audio: ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/mpeg', 'audio/wav', 'audio/aac'],
  document: [
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/vnd.ms-powerpoint',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'text/plain',
    'text/csv',
  ],
};

export const normalizeChatMimeType = (type = '') => String(type).split(';')[0].trim().toLowerCase();

export const getChatMediaKind = (file) => {
  const type = normalizeChatMimeType(file?.type || '');
  if (MIME_GROUPS.image.includes(type)) return 'image';
  if (MIME_GROUPS.video.includes(type)) return 'video';
  if (MIME_GROUPS.audio.includes(type)) return 'audio';
  return Object.entries(MIME_GROUPS).find(([, types]) => types.includes(type))?.[0] || null;
};

export const isChatMediaMessage = (content) =>
  typeof content === 'string' && content.startsWith(CHAT_MEDIA_PREFIX);

export const parseChatMediaMessage = (content) => {
  if (!isChatMediaMessage(content)) return null;
  try {
    const media = JSON.parse(content.slice(CHAT_MEDIA_PREFIX.length));
    return media?.storagePath && media?.kind ? media : null;
  } catch {
    return null;
  }
};

export async function uploadChatMedia({ conversationId, userId, file, kind, duration = null }) {
  if (!conversationId || !userId || !file) throw new Error('Missing chat attachment details.');
  const mediaKind = kind || getChatMediaKind(file);
  const mimeType = normalizeChatMimeType(file.type || '');
  if (!mediaKind || !Object.hasOwn(MIME_GROUPS, mediaKind)) {
    throw new Error('This file type is not supported in chat.');
  }
  if (file.size > MAX_CHAT_FILE_SIZE) throw new Error('Chat files must be 20 MB or smaller.');

  const extension = file.name?.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') ||
    (mediaKind === 'audio' ? 'webm' : 'bin');
  const storagePath = `${conversationId}/${userId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from('message-media').upload(storagePath, file, {
    contentType: mimeType || 'application/octet-stream',
    upsert: false,
  });
  if (uploadError) throw uploadError;

  const payload = {
    kind: mediaKind,
    storagePath,
    fileName: file.name || (mediaKind === 'audio' ? 'Voice note' : 'Attachment'),
    mimeType: mimeType || 'application/octet-stream',
    size: file.size,
    duration,
  };

  return CHAT_MEDIA_PREFIX + JSON.stringify(payload);
}

export async function getChatMediaSignedUrl(storagePath) {
  const { data, error } = await supabase.storage.from('message-media').createSignedUrl(storagePath, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}
