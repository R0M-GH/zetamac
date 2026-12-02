// npm test: request helpers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clientIp, isSameOriginRequest } from '../src/lib/server/http.ts';

const req = (headers) => new Request('http://localhost/api/x', { method: 'POST', headers });

test("clientIp prefers Vercel's own headers over x-forwarded-for", () => {
    assert.equal(clientIp(req({ 'x-forwarded-for': '6.6.6.6', 'x-vercel-forwarded-for': '1.2.3.4' })), '1.2.3.4');
    assert.equal(clientIp(req({ 'x-forwarded-for': '6.6.6.6', 'x-real-ip': '5.5.5.5' })), '5.5.5.5');
    assert.equal(clientIp(req({ 'x-forwarded-for': '7.7.7.7, 8.8.8.8' })), '7.7.7.7');
    assert.equal(clientIp(req({})), 'local');
});

test('clientIp groups IPv6 by /64 and stays short', () => {
    assert.equal(clientIp(req({ 'x-real-ip': '2001:db8:1:2:aaaa:bbbb:cccc:dddd' })), '2001:db8:1:2::/64');
    assert.ok(clientIp(req({ 'x-real-ip': 'x'.repeat(500) })).length <= 64);
});

test('the CSRF check wants the header and a same-origin Origin', () => {
    assert.equal(isSameOriginRequest(req({ host: 'a.test', origin: 'https://a.test', 'x-zetamac': '1' })), true);
    assert.equal(isSameOriginRequest(req({ host: 'a.test', origin: 'https://a.test' })), false);
    assert.equal(isSameOriginRequest(req({ host: 'a.test', origin: 'https://evil.test', 'x-zetamac': '1' })), false);
    assert.equal(isSameOriginRequest(req({ host: 'a.test', 'x-zetamac': '1' })), false);
});
