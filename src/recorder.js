/**
 * Canvas + Web Audio Muxed WebM Recorder for 9:16 YouTube Shorts capture.
 * Combines canvas.captureStream(fps) video track with AudioContext MediaStreamDestination
 * audio track (voiceover + SFX) into a single VP9+Opus WebM (with VP8/MP4 fallbacks).
 */
export class ShortsRecorder {
  constructor(canvas) {
    this.canvas = canvas;
    this.mediaRecorder = null;
    this.chunks = [];
    this.isRecording = false;
    this.onFinish = null;
  }

  static getSupportedMimeType(hasAudio = false) {
    const candidates = hasAudio
      ? [
          'video/webm;codecs=vp9,opus',
          'video/webm;codecs=vp8,opus',
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/mp4;codecs=avc1,mp4a.40.2',
          'video/webm',
        ]
      : [
          'video/webm;codecs=vp9',
          'video/webm;codecs=vp8',
          'video/mp4',
          'video/webm',
        ];
    for (const type of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return '';
  }

  start({
    fps = 60,
    filename = 'short.webm',
    audioStream = null,
    videoBitsPerSecond = 16_000_000,
    onFinish,
  } = {}) {
    if (this.isRecording) return false;
    if (typeof this.canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      throw new Error('이 브라우저는 Canvas MediaRecorder 녹화를 지원하지 않습니다.');
    }

    const canvasStream = this.canvas.captureStream(fps);
    const tracks = [...canvasStream.getVideoTracks()];
    const audioTracks = audioStream ? audioStream.getAudioTracks() : [];
    if (audioTracks.length > 0) {
      tracks.push(...audioTracks);
    }

    const hasAudio = audioTracks.length > 0;
    const combinedStream = new MediaStream(tracks);
    const mimeType = ShortsRecorder.getSupportedMimeType(hasAudio);
    const finalFilename =
      mimeType.startsWith('video/mp4') && filename.endsWith('.webm')
        ? filename.replace(/\.webm$/i, '.mp4')
        : filename;

    this.chunks = [];
    this.onFinish = onFinish;

    const options = {
      videoBitsPerSecond,
    };
    if (hasAudio) options.audioBitsPerSecond = 128_000;
    if (mimeType) options.mimeType = mimeType;

    this.mediaRecorder = new MediaRecorder(combinedStream, options);
    this.mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.mediaRecorder.onstop = () => {
      this.isRecording = false;
      const blob = new Blob(this.chunks, { type: mimeType || 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = finalFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 6000);
      if (this.onFinish) {
        this.onFinish({
          size: blob.size,
          filename: finalFilename,
          mimeType: mimeType || 'video/webm',
          hasAudio,
        });
      }
    };

    this.mediaRecorder.start(200);
    this.isRecording = true;
    return true;
  }

  stop() {
    if (!this.isRecording || !this.mediaRecorder) return;
    if (this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
  }
}
