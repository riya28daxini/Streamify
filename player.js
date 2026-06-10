/**
 * Streamify global audio player.
 * Host page: 1_Main_Project.html (or nav.html for legacy frameset).
 * Content pages call playSong() / pauseSong() — forwarded to the host.
 */
(function () {
    function getHostWindow() {
        try {
            if (window.parent !== window) {
                var parentAudio = window.parent.document.getElementById('streamify-audio');
                if (parentAudio) {
                    return window.parent;
                }
            }
        } catch (e) { /* blocked */ }

        try {
            if (window.top.frames && window.top.frames.nav) {
                var navDoc = window.top.frames.nav.document;
                if (navDoc && navDoc.getElementById('streamify-audio')) {
                    return window.top.frames.nav;
                }
            }
        } catch (e) { /* blocked */ }

        return window;
    }

    var host = getHostWindow();

    /* Content iframe / child frame — forward synchronously to host */
    if (host !== window) {
        function forward(method, args) {
            var player = host.StreamifyPlayer;
            if (player && player._ready) {
                player[method].apply(player, args);
            } else if (host.playSong && method === 'play') {
                host.playSong(args[0], args[1]);
            }
        }

        window.playSong = function (src, title) { forward('play', [src, title]); };
        window.pauseSong = function () { forward('pause', []); };
        window.stopSong = function () { forward('stop', []); };
        window.StreamifyPlayer = {
            play: window.playSong,
            pause: window.pauseSong,
            stop: window.stopSong,
            toggle: function () { forward('toggle', []); },
            getCurrent: function () {
                return host.StreamifyPlayer
                    ? host.StreamifyPlayer.getCurrent()
                    : { src: '', title: '' };
            }
        };
        return;
    }

    /* Already initialized on this window */
    if (window.StreamifyPlayer && window.StreamifyPlayer._ready) {
        return;
    }

    var audio = null;
    var currentSrc = '';
    var currentTitle = '';

    function getEl(id) {
        return document.getElementById(id);
    }

    function formatTime(seconds) {
        if (!seconds || isNaN(seconds)) return '0:00';
        var m = Math.floor(seconds / 60);
        var s = Math.floor(seconds % 60);
        return m + ':' + (s < 10 ? '0' : '') + s;
    }

    function updateUI() {
        var titleEl = getEl('player-title');
        var progressEl = getEl('player-progress');
        var timeEl = getEl('player-time');
        var playBtn = getEl('player-play');
        var bar = getEl('player-bar');

        if (titleEl) {
            titleEl.textContent = currentTitle || 'No song playing';
        }
        if (bar) {
            bar.style.display = currentSrc ? 'flex' : 'none';
        }
        if (progressEl && audio && audio.duration) {
            progressEl.value = (audio.currentTime / audio.duration) * 100;
        }
        if (timeEl && audio) {
            timeEl.textContent = formatTime(audio.currentTime) + ' / ' + formatTime(audio.duration);
        }
        if (playBtn && audio) {
            playBtn.textContent = audio.paused ? '▶' : '⏸';
        }
    }

    function pauseAllInDocument(doc) {
        if (!doc) return;
        var elements = doc.querySelectorAll('audio');
        for (var i = 0; i < elements.length; i++) {
            elements[i].pause();
        }
    }

    function pauseEverywhere() {
        pauseAllInDocument(document);

        var iframes = document.querySelectorAll('iframe');
        for (var i = 0; i < iframes.length; i++) {
            try {
                pauseAllInDocument(iframes[i].contentDocument);
            } catch (e) { /* ignore */ }
        }

        try {
            var frames = window.frames;
            for (var j = 0; j < frames.length; j++) {
                try {
                    pauseAllInDocument(frames[j].document);
                } catch (e) { /* ignore */ }
            }
        } catch (e) { /* ignore */ }
    }

    function resolveSrc(src) {
        if (!src || /^(https?:|\/|blob:|data:)/.test(src)) {
            return src;
        }
        try {
            return new URL(src, document.location.href).href;
        } catch (e) {
            return src;
        }
    }

    function init() {
        audio = getEl('streamify-audio');
        if (!audio) {
            audio = document.createElement('audio');
            audio.id = 'streamify-audio';
            audio.preload = 'metadata';
            document.body.appendChild(audio);
        }

        audio.addEventListener('timeupdate', updateUI);
        audio.addEventListener('loadedmetadata', updateUI);
        audio.addEventListener('ended', function () {
            currentSrc = '';
            updateUI();
        });
        audio.addEventListener('play', updateUI);
        audio.addEventListener('pause', updateUI);

        var progressEl = getEl('player-progress');
        if (progressEl && !progressEl._streamifyBound) {
            progressEl._streamifyBound = true;
            progressEl.addEventListener('input', function () {
                if (audio.duration) {
                    audio.currentTime = (progressEl.value / 100) * audio.duration;
                }
            });
        }

        var playBtn = getEl('player-play');
        if (playBtn && !playBtn._streamifyBound) {
            playBtn._streamifyBound = true;
            playBtn.addEventListener('click', function () {
                StreamifyPlayer.toggle();
            });
        }

        var stopBtn = getEl('player-stop');
        if (stopBtn && !stopBtn._streamifyBound) {
            stopBtn._streamifyBound = true;
            stopBtn.addEventListener('click', function () {
                StreamifyPlayer.stop();
            });
        }

        StreamifyPlayer._ready = true;
        updateUI();
    }

    var StreamifyPlayer = {
        _ready: false,

        play: function (src, title) {
            if (!audio) init();
            pauseEverywhere();

            title = title || '';
            var resolved = resolveSrc(src);

            if (currentSrc !== resolved) {
                audio.src = resolved;
                currentSrc = resolved;
                currentTitle = title;
                audio.load();
            } else {
                currentTitle = title;
            }

            audio.play().catch(function (err) {
                console.warn('Streamify: playback failed —', err.message);
            });
            updateUI();
        },

        pause: function () {
            if (audio) audio.pause();
            updateUI();
        },

        stop: function () {
            if (audio) {
                audio.pause();
                audio.currentTime = 0;
            }
            updateUI();
        },

        toggle: function () {
            if (!audio || !currentSrc) return;
            if (audio.paused) {
                audio.play().catch(function () {});
            } else {
                audio.pause();
            }
            updateUI();
        },

        isPlaying: function (src) {
            return audio && currentSrc === resolveSrc(src) && !audio.paused;
        },

        getCurrent: function () {
            return { src: currentSrc, title: currentTitle };
        }
    };

    function playSong(src, title) {
        StreamifyPlayer.play(src, title);
    }

    function pauseSong() {
        StreamifyPlayer.pause();
    }

    function stopSong() {
        StreamifyPlayer.stop();
    }

    window.StreamifyPlayer = StreamifyPlayer;
    window.playSong = playSong;
    window.pauseSong = pauseSong;
    window.stopSong = stopSong;

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
