// 交貨詳細頁的「下一步」（lib/nextStep.js），不需要 MySQL / The "next step" of the delivery page (lib/nextStep.js); needs no MySQL
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { nextStep } = require('../lib/nextStep');

const slot = '2026-12-09 15:00 - 17:00';
const step = (status, documentCount = 0, isDeclined = false) => nextStep({ status, isDeclined, documentCount, slot });

test('before the delivery leaves, it only tells when it is expected, also without documents', () => {
    assert.deepEqual(step('SCHEDULED'), { kind: 'light', key: 'scheduled', params: { slot }, action: null });
    assert.deepEqual(step('PREPARING'), { kind: 'light', key: 'preparing', params: { slot }, action: null });
});

test('on the way or on site without a quality document: a warning with a message to the supplier', () => {
    assert.deepEqual(step('IN_TRANSIT', 0), { kind: 'warning', key: 'inTransitNoDocuments', params: { slot }, action: 'messages' });
    assert.deepEqual(step('DELIVERED', 0), { kind: 'warning', key: 'deliveredNoDocuments', params: {}, action: 'messages' });
});

test('on the way or on site with a document (boundary: one document is enough): only information', () => {
    assert.deepEqual(step('IN_TRANSIT', 1), { kind: 'light', key: 'inTransit', params: { slot }, action: null });
    assert.deepEqual(step('DELIVERED', 1), { kind: 'light', key: 'delivered', params: {}, action: null });
    assert.equal(step('DELIVERED', 3).key, 'delivered');
});

test('inspected: the contractor completes the delivery and rates the supplier', () => {
    assert.deepEqual(step('INSPECTED', 1), { kind: 'warning', key: 'inspected', params: {}, action: 'rate' });
});

test('nothing when the loop is closed or the supplier declined (the page already explains it)', () => {
    assert.equal(step('COMPLETED', 1), null);
    assert.equal(step('SCHEDULED', 0, true), null);
    assert.equal(step('IN_TRANSIT', 0, true), null);
});
