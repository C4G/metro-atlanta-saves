export type MaterialKind = 'video' | 'slides' | 'document' | 'image' | 'link';

export const MATERIAL_KINDS: { value: MaterialKind; label: string; icon: string }[] = [
  { value: 'video', label: 'Video', icon: 'play_circle' },
  { value: 'slides', label: 'Slides', icon: 'slideshow' },
  { value: 'document', label: 'Document', icon: 'description' },
  { value: 'image', label: 'Image', icon: 'image' },
  { value: 'link', label: 'Link', icon: 'link' },
];

export const MATERIAL_VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];

export const MATERIAL_FILE_TYPES = [
  ...MATERIAL_VIDEO_TYPES,
  'application/pdf',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg',
  'image/png',
  'image/webp',
];

export const MAX_MATERIAL_VIDEO_BYTES = 500 * 1024 * 1024;
export const MAX_MATERIAL_FILE_BYTES = 50 * 1024 * 1024;

export const POWERPOINT_TYPES = [
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
];

export const kindForFile = (type: string): MaterialKind =>
  type.startsWith('video/')
    ? 'video'
    : type.startsWith('image/')
      ? 'image'
      : POWERPOINT_TYPES.includes(type)
        ? 'slides'
        : 'document';

export const videoEmbedUrl = (url: string): string | null => {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const id =
        parsed.searchParams.get('v') ?? (parsed.pathname.startsWith('/shorts/') ? parsed.pathname.split('/')[2] : null);
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1);
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (host === 'vimeo.com') {
      const id = parsed.pathname.split('/').find((part) => /^\d+$/.test(part));
      return id ? `https://player.vimeo.com/video/${encodeURIComponent(id)}` : null;
    }
    return null;
  } catch {
    return null;
  }
};

export const kindForLink = (url: string): MaterialKind => (videoEmbedUrl(url) ? 'video' : 'link');

export type ProgramMaterialView = {
  id: string;
  programId: string | null;
  title: string;
  description: string | null;
  kind: MaterialKind;
  month: number | null;
  sessionId: string | null;
  url: string | null;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  isShared: boolean;
  createdAt: string;
  viewed: boolean;
  openedCount: number | null;
};
