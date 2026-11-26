import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../server/netguard.js';

test('private visitors only', () => {
  for (const ip of ['10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.122.1', '::ffff:192.168.1.5', 'fd12::1', 'fe80::1%eth0'])
    assert.equal(g.isPrivateVisitor(ip), true, ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '127.0.0.1', '::1', '100.64.0.1', '2001:db8::1', '', 'junk'])
    assert.equal(g.isPrivateVisitor(ip), false, ip);
});

test("this machine's own public IPv4 switches the app off", () => {
  assert.equal(g.isPublicOwnV4('203.0.113.7'), true);
  for (const ip of ['192.168.1.5', '10.0.0.2', '127.0.0.1', '169.254.3.4', '100.100.1.1']) assert.equal(g.isPublicOwnV4(ip), false, ip);
  const iface = (address, family = 'IPv4') => ({ eth0: [{ address, family }] });
  assert.equal(g.checkOwn(iface('203.0.113.7')), '203.0.113.7');
  assert.equal(g.allowed({ socket: { remoteAddress: '192.168.1.9' }, headers: {} }).why, 'public-machine');
  assert.equal(g.checkOwn({ ...iface('192.168.1.5'), wg: [{ address: '2001:db8::5', family: 'IPv6' }] }), '');
});

test('an unreadable address list never crashes the app', () => {
  g.checkOwn({ eth0: [{ address: '192.168.1.5', family: 'IPv4' }] });
  const broken = new Proxy({}, { ownKeys() { throw new Error('error 97'); } });
  assert.equal(g.checkOwn(broken), '');
});

test('visitor comes from nginx X-Real-IP; loopback only in development', () => {
  g.checkOwn({ eth0: [{ address: '192.168.1.5', family: 'IPv4' }] });
  const req = (peer, realIp) => ({ socket: { remoteAddress: peer }, headers: realIp ? { 'x-real-ip': realIp } : {} });
  assert.equal(g.allowed(req('127.0.0.1', '192.168.122.1'), true).ok, true);
  assert.equal(g.allowed(req('127.0.0.1', '8.8.8.8'), true).ok, false);
  assert.equal(g.allowed(req('127.0.0.1'), true).ok, false);          // a tunnel program on the machine itself
  assert.equal(g.allowed(req('127.0.0.1'), false).ok, true);          // `node server/main.js` on a laptop
  assert.equal(g.allowed(req('127.0.0.1', '127.0.0.1'), false).ok, false);
  assert.equal(g.allowed(req('8.8.8.8', '192.168.1.2'), true).ok, false); // X-Real-IP is trusted only from loopback
  assert.equal(g.allowed({ socket: { remoteAddress: '10.0.0.4' }, headers: { 'x-forwarded-for': '8.8.8.8' } }, true).ok, true);
});
