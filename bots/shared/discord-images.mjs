const CDN_HOSTS = new Set(['cdn.discordapp.com', 'media.discordapp.net']);
const MAX_IMAGES = 4;
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const HEIC_NOTICE = 'JPG나 화면 캡처로 올려 주세요';
const UNSUPPORTED_NOTICE = 'JPG, PNG, WebP 이미지만 읽을 수 있습니다.';
const OVERSIZE_NOTICE = '이미지 한 장은 5MiB까지 읽을 수 있습니다.';
const DOWNLOAD_NOTICE = '이미지를 내려받지 못했습니다. 다시 첨부해 주세요.';
const REFERENCE_NOTICE = '원본 메시지의 첨부를 확인하지 못했습니다. 다시 첨부해 주세요.';
const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const files = message => Array.from(message.attachments?.values?.() || message.attachments || []);
const isOwner = (message, id) => !!id && message?.author?.id === id && !message.author.bot && !message.webhookId;
const channel = message => message.channelId || message.channel?.id;
const heicHint = attachment => /\.(?:heic|heif)$/i.test(attachment.name || '') || /^image\/(?:heic|heif)(?:-sequence)?(?:;|$)/i.test(attachment.contentType || '');

export function isDiscordImageAttachment(attachment) {
  return /\.(?:jpe?g|png|webp)$/i.test(attachment.name || '') || /^image\/(?:jpeg|png|webp)(?:;|$)/i.test(attachment.contentType || '') || heicHint(attachment);
}

function imageType(data) {
  if (data.subarray(0, 8).equals(PNG_SIGNATURE)) return 'image/png';
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return 'image/jpeg';
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (data.toString('ascii', 4, 8) === 'ftyp' && /(?:heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(data.toString('ascii', 8, 32))) return 'image/heic';
  return null;
}

function attachmentURL(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || !CDN_HOSTS.has(url.hostname) || !url.pathname.startsWith('/attachments/') ||
    url.username || url.password || url.port || url.hash) throw new Error(DOWNLOAD_NOTICE);
  return url;
}

async function downloadImage(attachment, {fetchImpl, signal}) {
  if (heicHint(attachment)) return {notice: HEIC_NOTICE};
  if (!isDiscordImageAttachment(attachment)) return {notice: UNSUPPORTED_NOTICE};
  if (attachment.size > MAX_BYTES) return {notice: OVERSIZE_NOTICE};
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  const downloadSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    downloadSignal.throwIfAborted();
    const response = await fetchImpl(attachmentURL(attachment.url), {redirect: 'error', signal: downloadSignal});
    if (!response.ok || response.redirected || !response.body) {
      await response.body?.cancel();
      return {notice: DOWNLOAD_NOTICE};
    }
    if (Number(response.headers.get('content-length')) > MAX_BYTES) {
      await response.body.cancel();
      return {notice: OVERSIZE_NOTICE};
    }
    const chunks = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      downloadSignal.throwIfAborted();
      bytes += chunk.byteLength;
      if (bytes > MAX_BYTES) return {notice: OVERSIZE_NOTICE};
      chunks.push(Buffer.from(chunk));
    }
    downloadSignal.throwIfAborted();
    const data = Buffer.concat(chunks, bytes);
    const mediaType = imageType(data);
    if (mediaType === 'image/heic') return {notice: HEIC_NOTICE};
    if (!mediaType) return {notice: UNSUPPORTED_NOTICE};
    return {image: {mediaType, data}};
  } catch {
    return {notice: timeout.aborted ? '이미지 다운로드 시간이 초과됐습니다. 다시 첨부해 주세요.' : DOWNLOAD_NOTICE};
  }
}

export async function collectDiscordImages(message, {
  ownerId, signal, fetchImpl = fetch, imagesOnly = false,
  fetchReference = (current, id) => current.channel.messages.fetch({message: id, force: true, cache: false}),
} = {}) {
  const images = [], notices = [];
  if (!isOwner(message, ownerId) || !channel(message) || signal?.aborted) return {images, notices};
  let source = message;
  let attachments = files(source);
  const reference = message.reference;
  if (!attachments.length && reference?.messageId) {
    if ((reference.channelId && reference.channelId !== channel(message)) ||
      (reference.guildId && reference.guildId !== message.guildId)) return {images, notices: [REFERENCE_NOTICE]};
    try { source = await fetchReference(message, reference.messageId); }
    catch { return {images, notices: [REFERENCE_NOTICE]}; }
    if (!isOwner(source, ownerId) || source.id !== reference.messageId || channel(source) !== channel(message) ||
      source.guildId !== message.guildId) return {images, notices};
    attachments = files(source);
  }
  if (!attachments.length) return {images, notices, source: source === message ? undefined : source};
  if (imagesOnly) attachments = attachments.filter(isDiscordImageAttachment);
  if (!attachments.length) return {images, notices, source};
  if (attachments.length > MAX_IMAGES) notices.push('첨부는 한 요청에 최대 4장까지 읽을 수 있습니다.');
  const downloaded = await Promise.all(attachments.slice(0, MAX_IMAGES).map(attachment =>
    downloadImage(attachment, {fetchImpl, signal})));
  for (const {image, notice} of downloaded) {
    if (image) images.push(image);
    if (notice && !notices.includes(notice)) notices.push(notice);
  }
  return {images, notices, source};
}

export function discordImageSummary(images, notices) {
  return [`이미지 ${images.length}장 처리`, ...notices].join('\n');
}
