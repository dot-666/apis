const axios = require('axios');
const ytv = require('../../lib/ytv');

module.exports = {
    name: 'Ytmp3',
    desc: 'Download YouTube audio as MP3 (default 128 kbps; optional bitrate=128, 256, or 320)',
    category: 'Downloader',
    params: ['apikey', 'url'],
    async run(req, res) {
        const { url } = req.query;
        if (!url) return res.status(400).json({ status: false, error: 'url is required' });
        try {
            res.json(await ytmp3(url, req.query.bitrate || '128'));
        } catch (e) {
            res.status(e.statusCode || 502).json({ status: false, error: e.message });
        }
    }
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function isMusicUrl(url) { return /music\.youtube\.com/i.test(url); }

function formatDuration(seconds) {
    const s = parseInt(seconds) || 0;
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// ── Scrape music.youtube.com for rich music metadata ─────────────────────────

async function scrapeMetadata(videoId) {
    const meta = { title: null, artist: null, album: null, thumbnail: null, duration: null };
    try {
        const { data: html } = await axios.get(
            `https://music.youtube.com/watch?v=${videoId}`,
            { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/125.0.0.0 Safari/537.36', 'Accept-Language': 'en-US,en;q=0.9' }, timeout: 12000, decompress: true }
        );

        const prMatch = html.match(/ytInitialPlayerResponse\s*=\s*(\{.+?\})\s*;?\s*(?:var\s|<\/script>)/s);
        if (prMatch) {
            try {
                const vd = JSON.parse(prMatch[1])?.videoDetails;
                if (vd) {
                    meta.title    = vd.title  || null;
                    meta.artist   = vd.author || null;
                    meta.duration = vd.lengthSeconds ? formatDuration(vd.lengthSeconds) : null;
                    const thumbs  = vd.thumbnail?.thumbnails || [];
                    if (thumbs.length) meta.thumbnail = thumbs[thumbs.length - 1].url;
                }
            } catch (_) {}
        }

        const ydMatch = html.match(/ytInitialData\s*=\s*(\{.+?\})\s*;?\s*(?:var\s|<\/script>)/s);
        if (ydMatch) {
            try {
                const tabs = JSON.parse(ydMatch[1])?.contents
                    ?.singleColumnMusicWatchNextResultsRenderer?.tabbedRenderer
                    ?.watchNextTabbedResultsRenderer?.tabs || [];
                for (const tab of tabs) {
                    const content = tab?.tabRenderer?.content?.musicQueueRenderer?.content
                        ?.playlistPanelRenderer?.contents?.[0]?.playlistPanelVideoRenderer;
                    if (!content) continue;
                    const titleRuns = content?.title?.runs;
                    if (titleRuns?.[0]?.text) meta.title = titleRuns[0].text;
                    const parts = (content?.longBylineText?.runs || [])
                        .map(r => r.text).filter(t => t && t.trim() !== '•' && t.trim() !== '');
                    if (parts[0]) meta.artist = parts[0];
                    if (parts[1]) meta.album  = parts[1];
                    break;
                }
            } catch (_) {}
        }

        if (!meta.title) {
            const m = html.match(/<meta[^>]+property="og:title"[^>]+content="([^"]+)"/i)
                   || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:title"/i);
            if (m) meta.title = m[1].replace(/ - YouTube Music$/, '').trim();
        }
        if (!meta.thumbnail) {
            const m = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)
                   || html.match(/<meta[^>]+content="([^"]+)"[^>]+property="og:image"/i);
            if (m) meta.thumbnail = m[1];
        }
    } catch (_) {}
    return meta;
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function ytmp3(rawUrl, bitrate = '128') {
    const videoId   = ytv.extractVideoId(rawUrl);
    const fromMusic = isMusicUrl(rawUrl);

    const [audio, meta] = await Promise.all([
        ytv.getAudioUrl(videoId, bitrate),
        fromMusic ? scrapeMetadata(videoId) : Promise.resolve({ title: null, artist: null, album: null, thumbnail: null, duration: null }),
    ]);

    const title     = meta.title     || audio.title     || 'Unknown Title';
    const artist    = meta.artist    || null;
    const duration  = meta.duration  || (audio.duration ? formatDuration(audio.duration) : null);
    const thumbnail = meta.thumbnail || audio.thumbnail || `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;

    const result = {
        status:      true,
        title,
        downloadUrl: audio.downloadUrl,
        thumbnail,
        source: fromMusic
            ? `https://music.youtube.com/watch?v=${videoId}`
            : `https://www.youtube.com/watch?v=${videoId}`,
        format:   'mp3',
        duration,
        bitrate:  audio.bitrate,
    };

    if (artist)     result.artist = artist;
    if (meta.album) result.album  = meta.album;

    return result;
}
