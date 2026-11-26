const ytv = require('../../lib/ytv');

module.exports = {
    name: 'YouTubeDL',
    desc: 'Convert a YouTube video to MP3 (default 128 kbps; optional bitrate=128, 256, or 320)',
    category: 'Downloader',
    params: ['apikey', 'url'],
    async run(req, res) {
        const { url } = req.query;
        if (!url) return res.status(400).json({ status: false, error: 'url is required' });

        let videoId;
        try {
            videoId = ytv.extractVideoId(url);
        } catch (error) {
            return res.status(400).json({ status: false, error: error.message });
        }

        try {
            const audio = await ytv.getAudioUrl(videoId, req.query.bitrate || '128');
            return res.json({
                status: true,
                title: audio.title || 'Unknown Title',
                downloadUrl: audio.downloadUrl,
                thumbnail: audio.thumbnail,
                duration: audio.duration,
                format: 'mp3',
                bitrate: audio.bitrate,
                source: `https://www.youtube.com/watch?v=${videoId}`,
            });
        } catch (error) {
            return res.status(error.statusCode || 502).json({ status: false, error: error.message });
        }
    }
};
