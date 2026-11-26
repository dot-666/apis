'use strict';

const axios = require('axios');

const API_BASE = (process.env.XCASPER_YTV_API_BASE || 'https://ytv.xcasper.space/api').replace(/\/+$/, '');
const YOUTUBE_HOSTS = new Set([
    'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
    'youtu.be', 'www.youtu.be', 'youtube-nocookie.com', 'www.youtube-nocookie.com',
]);

function badRequest(message) {
    const error = new Error(message);
    error.statusCode = 400;
    return error;
}

function extractVideoId(input) {
    const value = String(input ?? '').trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(value)) return value;

    let parsed;
    try {
        parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    } catch (_) {
        throw badRequest('Invalid YouTube URL');
    }

    const host = parsed.hostname.toLowerCase();
    if (!YOUTUBE_HOSTS.has(host)) throw badRequest('Invalid YouTube URL');

    let id = parsed.searchParams.get('v');
    if (!id && (host === 'youtu.be' || host === 'www.youtu.be')) {
        id = parsed.pathname.split('/').filter(Boolean)[0];
    }
    if (!id) {
        const match = parsed.pathname.match(/^\/(?:shorts|live|embed|v)\/([a-zA-Z0-9_-]{11})(?:\/|$)/);
        id = match?.[1];
    }

    if (!id || !/^[a-zA-Z0-9_-]{11}$/.test(id)) throw badRequest('Invalid YouTube URL');
    return id;
}

function errorFromResponse(error) {
    const message = error?.response?.data?.error;
    return new Error(message || error.message || 'X CASPER YouTube API request failed');
}

async function getJson(path, params) {
    try {
        const response = await axios.get(`${API_BASE}${path}`, {
            params,
            timeout: 25000,
            headers: { Accept: 'application/json' },
        });
        const data = response.data;
        if (!data || typeof data !== 'object') throw new Error('X CASPER returned an invalid response');
        if (data.success === false) throw new Error(data.error || 'X CASPER request failed');
        return data;
    } catch (error) {
        throw errorFromResponse(error);
    }
}

async function searchVideos(query) {
    const data = await getJson('/search', { q: String(query).trim() });
    return Array.isArray(data.results) ? data.results.filter(item => item?.type === 'video' && item?.id) : [];
}

async function getVideoMetadata(videoId) {
    try {
        const results = await searchVideos(videoId);
        return results.find(item => item.id === videoId) || null;
    } catch (_) {
        // Metadata is optional; the stable download endpoint can still be returned.
        return null;
    }
}

function makeDownloadUrl(videoId, format, optionName, optionValue) {
    const params = new URLSearchParams({ format, [optionName]: String(optionValue) });
    return `${API_BASE}/download/${encodeURIComponent(videoId)}?${params.toString()}`;
}

async function getAudioUrl(videoId, bitrate = '128') {
    const id = extractVideoId(videoId);
    const selectedBitrate = String(bitrate);
    if (!['128', '256', '320'].includes(selectedBitrate)) {
        throw badRequest('Unsupported audio bitrate. Use 128, 256, or 320 kbps.');
    }

    const metadata = await getVideoMetadata(id);
    return {
        downloadUrl: makeDownloadUrl(id, 'mp3', 'bitrate', selectedBitrate),
        title: metadata?.title || null,
        duration: metadata?.duration_seconds ?? null,
        thumbnail: metadata?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        bitrate: selectedBitrate,
        videoId: id,
    };
}

async function getVideoUrl(videoId, quality = '360') {
    const id = extractVideoId(videoId);
    const selectedQuality = String(quality);
    if (!['144', '240', '360', '720', '1080'].includes(selectedQuality)) {
        throw badRequest('Unsupported video quality. Use 144, 240, 360, 720, or 1080.');
    }

    const metadata = await getVideoMetadata(id);
    return {
        downloadUrl: makeDownloadUrl(id, 'mp4', 'quality', selectedQuality),
        title: metadata?.title || null,
        duration: metadata?.duration_seconds ?? null,
        thumbnail: metadata?.thumbnail || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        quality: selectedQuality,
        videoId: id,
    };
}

module.exports = { extractVideoId, searchVideos, getAudioUrl, getVideoUrl };
