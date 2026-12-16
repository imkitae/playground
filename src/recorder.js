/**
 * Canvas WebM Recorder for 9:16 YouTube Shorts capture.
 * Uses MediaRecorder with VP9/VP8 fallback.
 */
export class ShortsRecorder {
  constructor(canvas) {
    this.canvas = canvas;
    this.mediaRecorder = null;
    this.chunks = [];
    this.isRecording = false;
    this.onFinish = null;
  }

  static getSupportedMimeType() {
    const candidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    for (const type of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return '';
  }

  start({ fps = 60, filename = 'short.webm', onFinish } = {}) {
    if (this.isRecording) return false;
    if (typeof this.canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      throw new Error('이 브라우저는 Canvas MediaRecorder 녹화를 지원하지 않습니다.');
    }

    const mimeType = ShortsRecorder.getSupportedMimeType();
    const stream = this.canvas.captureStream(fps);
    this.chunks = [];
    this.onFinish = onFinish;

    const options = {
      videoBitsPerSecond: 12_000_000,
    };
    if (mimeType) options.mimeType = mimeType;

    this.mediaRecorder = new MediaRecorder(stream, options);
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
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      if (this.onFinish) this.onFinish({ size: blob.size, filename });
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
