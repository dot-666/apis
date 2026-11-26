const ytv = require('../../lib/ytv');

module.exports = {
    name: 'YouTubePlay',
    desc: 'Search YouTube and get MP3 (default 128 kbps; optional bitrate=128, 256, or 320)',
    category: 'Downloader',
    params: ['apikey', 'query'],
    async run(req, res) {
        const { query } = req.query;
        if (!query) return res.status(400).json({ status: false, error: "Missing 'query'" });

        try {
            const videos = await ytv.searchVideos(query);
            const video = videos[0];
            if (!video) return res.status(404).json({ status: false, error: 'No results found' });

            const audio = await ytv.getAudioUrl(video.id, req.query.bitrate || '128');
            return res.json({
                status: true,
                title: audio.title || video.title,
                downloadUrl: audio.downloadUrl,
                thumbnail: audio.thumbnail || video.thumbnail,
                duration: video.duration || null,
                source: `https://www.youtube.com/watch?v=${video.id}`,
                format: 'mp3',
                bitrate: audio.bitrate,
            });
        } catch (error) {
            return res.status(error.statusCode || 502).json({ status: false, error: error.message });
        }
    }
};
