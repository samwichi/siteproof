// lib/breakable.js: the places where an e-mail may wrap, and that nothing from the data is ever left unescaped
const test = require('node:test');
const assert = require('node:assert/strict');
const { breakable } = require('../lib/breakable');

test('an e-mail may wrap after the @ and before each dot', () => {
    assert.equal(breakable('office@formosabuild.example.com'), 'office@<wbr>formosabuild<wbr>.example<wbr>.com');
});

test('the text is escaped before the break marks are added', () => {
    assert.equal(breakable('<b>"x"</b>&\'y\''), '&lt;b&gt;&quot;x&quot;&lt;/b&gt;&amp;&#39;y&#39;');
    assert.ok(!breakable('<script>alert(1)</script>').includes('<script'));
});

test('empty values give an empty string', () => {
    assert.equal(breakable(null), '');
    assert.equal(breakable(undefined), '');
    assert.equal(breakable(''), '');
});
