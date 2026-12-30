'use strict';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { escapeXml, cdata, splitCategories, stripInvalidXmlChars } = require('../src/xml');

describe('xml helpers', () => {
  it('escapes XML special characters and keeps Hungarian letters', () => {
    assert.equal(
      escapeXml(`Árvíztűrő <tükörfúrógép> & "idézet" 'aposztróf'`),
      'Árvíztűrő &lt;tükörfúrógép&gt; &amp; &quot;idézet&quot; &apos;aposztróf&apos;',
    );
  });

  it('strips invalid XML control characters', () => {
    assert.equal(stripInvalidXmlChars('ok\u0000\u0008 szöveg'), 'ok szöveg');
  });

  it('splits CDATA terminators safely', () => {
    assert.equal(cdata('előtte ]]> utána'), '<![CDATA[előtte ]]]]><![CDATA[> utána]]>');
  });

  it('splits comma-separated categories and drops blanks', () => {
    assert.deepEqual(splitCategories('AI, Közgazdaság / Befektetés,IT / Tech,'), [
      'AI',
      'Közgazdaság / Befektetés',
      'IT / Tech',
    ]);
    assert.deepEqual(splitCategories(null), []);
    assert.deepEqual(splitCategories(''), []);
  });
});
