import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extensionForAudioMime,
  formatRecordingDuration,
  MAX_AUDIO_BYTES,
  normalizeAudioMime,
  normalizeWhisperLanguage,
  sanitizeTranscriptText,
  validateAudioBlobMeta,
} from './audioTranscription';

describe('audioTranscription helpers', () => {
  it('validates audio blob metadata and rejects empty or oversized blobs', () => {
    const empty = validateAudioBlobMeta({ size: 120, type: 'audio/webm' });
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.code, 'empty_audio');

    const huge = validateAudioBlobMeta({ size: MAX_AUDIO_BYTES + 1, type: 'audio/webm' });
    assert.equal(huge.ok, false);
    if (!huge.ok) assert.equal(huge.code, 'too_large');

    const badMime = validateAudioBlobMeta({ size: 5000, type: 'application/pdf' });
    assert.equal(badMime.ok, false);
    if (!badMime.ok) assert.equal(badMime.code, 'unsupported_format');

    const okWebm = validateAudioBlobMeta({ size: 8192, type: 'audio/webm;codecs=opus' });
    assert.equal(okWebm.ok, true);
    if (okWebm.ok) {
      assert.equal(okWebm.mimeType, 'audio/webm');
      assert.equal(okWebm.filename, 'recording.webm');
    }

    const okMp4 = validateAudioBlobMeta({ size: 12000, type: 'audio/mp4' });
    assert.equal(okMp4.ok, true);
    if (okMp4.ok) {
      assert.equal(okMp4.filename, 'recording.m4a');
    }
  });

  it('normalizes mime types, extensions, languages and durations', () => {
    assert.equal(normalizeAudioMime('video/webm;codecs=vp8'), 'audio/webm');
    assert.equal(extensionForAudioMime('audio/ogg;codecs=opus'), 'ogg');
    assert.equal(normalizeWhisperLanguage('pt-BR'), 'pt');
    assert.equal(normalizeWhisperLanguage('en-US'), 'en');
    assert.equal(normalizeWhisperLanguage(undefined), 'pt');
    assert.equal(formatRecordingDuration(0), '00:00');
    assert.equal(formatRecordingDuration(65), '01:05');
    assert.equal(sanitizeTranscriptText('  Almoço   35   VR \n'), 'Almoço 35 VR');
  });
});
