import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { findSocialMediaLink } from '../src/linkDetector.js';

describe('findSocialMediaLink', () => {
  test('detects a facebook.com link', () => {
    const result = findSocialMediaLink('check this out https://www.facebook.com/somepage/posts/123');
    assert.deepStrictEqual(result, { platform: 'facebook', url: 'https://www.facebook.com/somepage/posts/123' });
  });

  test('detects fb.watch as facebook', () => {
    const result = findSocialMediaLink('lihat https://fb.watch/abc123');
    assert.strictEqual(result?.platform, 'facebook');
  });

  test('detects instagram.com link', () => {
    const result = findSocialMediaLink('https://instagram.com/p/xyz');
    assert.strictEqual(result?.platform, 'instagram');
  });

  test('detects x.com as twitter', () => {
    const result = findSocialMediaLink('https://x.com/user/status/123');
    assert.strictEqual(result?.platform, 'twitter');
  });

  test('detects twitter.com as twitter', () => {
    const result = findSocialMediaLink('https://twitter.com/user/status/123');
    assert.strictEqual(result?.platform, 'twitter');
  });

  test('detects tiktok.com link', () => {
    const result = findSocialMediaLink('https://www.tiktok.com/@user/video/123');
    assert.strictEqual(result?.platform, 'tiktok');
  });

  test('detects youtube.com link', () => {
    const result = findSocialMediaLink('https://www.youtube.com/watch?v=abc');
    assert.strictEqual(result?.platform, 'youtube');
  });

  test('detects youtu.be short link', () => {
    const result = findSocialMediaLink('https://youtu.be/abc123');
    assert.strictEqual(result?.platform, 'youtube');
  });

  test('detects threads.net link', () => {
    const result = findSocialMediaLink('https://www.threads.net/@user/post/abc123');
    assert.strictEqual(result?.platform, 'threads');
  });

  test('detects threads.com link', () => {
    const result = findSocialMediaLink('https://www.threads.com/@user/post/abc123');
    assert.strictEqual(result?.platform, 'threads');
  });

  test('returns null for plain text with no URL', () => {
    assert.strictEqual(findSocialMediaLink('no link here at all'), null);
  });

  test('returns null for a non-social URL', () => {
    assert.strictEqual(findSocialMediaLink('read this https://example.com/article'), null);
  });

  test('strips trailing punctuation from the URL', () => {
    const result = findSocialMediaLink('lihat ni https://www.facebook.com/page/posts/123.');
    assert.strictEqual(result?.url, 'https://www.facebook.com/page/posts/123');
  });

  test('picks the first social link when multiple URLs are present', () => {
    const result = findSocialMediaLink('see https://example.com/x and https://instagram.com/p/abc too');
    assert.strictEqual(result?.platform, 'instagram');
  });

  test('does not false-positive on a host that merely contains a platform name', () => {
    assert.strictEqual(findSocialMediaLink('https://notfacebook.com/fake'), null);
  });
});
