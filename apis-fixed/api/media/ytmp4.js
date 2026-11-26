const ytv = require('../../lib/ytv');

module.exports = {
    name: 'Ytmp4',
    desc: 'Get an MP4 download stream (default 360p; optional quality=144, 240, 360, 720, or 1080; provider fallback may differ)',
    category: 'Downloader',
    params: ['apikey', 'url'],
    async run(req, res) {
        const inputUrl = req.query.url;
        if (!inputUrl) return res.status(400).json({ status: false, error: 'url is required' });

        let videoId;
        try {
            videoId = ytv.extractVideoId(inputUrl);
        } catch (error) {
            return res.status(400).json({ status: false, error: error.message });
        }

        try {
            const video = await ytv.getVideoUrl(videoId, req.query.quality || '360');
            return res.json({
                status: true,
                title: video.title || `YouTube video ${videoId}`,
                downloadUrl: video.downloadUrl,
                thumbnail: video.thumbnail,
                source: `https://www.youtube.com/watch?v=${videoId}`,
                format: 'mp4',
                duration: video.duration,
                requestedQuality: video.quality,
                downloadMode: 'stream',
            });
        } catch (error) {
            return res.status(error.statusCode || 502).json({ status: false, error: error.message });
        }
    }
};
