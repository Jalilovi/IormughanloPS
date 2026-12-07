import assert from 'node:assert/strict';
import test from 'node:test';
import { editableContent, invalidateContentCache, loadContent } from '../src/services/contentService.js';
import { getPrograms } from '../src/services/dataService.js';
import { getPracticeData, practiceCatalog } from '../src/services/practiceData.js';
import { loadLocale, t } from '../src/i18n/i18n.js';

const json = Response.json.bind(Response);
const program = (id) => ({ items: [{ id }] });
const track = practiceCatalog[0];
const resource = (id) => ({ resources: [{ id }] });

function mockContent(testContext, overrides, bundled) {
  invalidateContentCache();
  testContext.after(invalidateContentCache);
  return testContext.mock.method(globalThis, 'fetch', async (path, options) => {
    if (path instanceof URL) {
      assert.equal(path.pathname, '/rest/v1/ips_content_overrides');
      assert.equal(options.cache, 'no-store');
      return overrides(path.searchParams);
    }
    return bundled(path);
  });
}

test('an index outage serves bundled data without trapping programs, practice or translations', async (context) => {
  let online = false;
  let indexCalls = 0;
  const documents = { programs: program('published'), resources: resource('published'), 'locale-en': { sample: 'Published' } };
  mockContent(context, (query) => {
    if (query.get('select') === 'dataset') {
      indexCalls++;
      if (!online) throw new TypeError('Network error');
      return json(Object.keys(documents).map((dataset) => ({ dataset })));
    }
    return json([{ document: documents[query.get('dataset').slice(3)] }]);
  }, (path) => json({
    [editableContent.programs]: program('bundled'),
    [editableContent.resources]: resource('bundled'),
    [editableContent['locale-en']]: { sample: 'Bundled' },
  }[path]));

  const first = await Promise.all([getPrograms(), getPracticeData(track, ['resources']), loadLocale('en')]);
  assert.equal(first[0][0].id, 'bundled');
  assert.ok(first[1].resources.has('bundled'));
  assert.equal(t('sample', 'en'), 'Bundled');
  assert.equal(indexCalls, 1);

  online = true;
  const second = await Promise.all([getPrograms(), getPracticeData(track, ['resources']), loadLocale('en')]);
  assert.equal(second[0][0].id, 'published');
  assert.ok(second[1].resources.has('published'));
  assert.equal(t('sample', 'en'), 'Published');
  assert.equal(indexCalls, 2);
  await getPrograms();
  assert.equal(indexCalls, 2);
});

test('a failed override or bundled request can be retried', async (context) => {
  let publishedReady = false;
  let bundledReady = true;
  mockContent(context, (query) => {
    if (query.get('select') === 'dataset') return json([{ dataset: 'programs' }]);
    return publishedReady ? json([{ document: program('published') }]) : new Response(null, { status: 503 });
  }, () => bundledReady ? json(program('bundled')) : new Response(null, { status: 503 }));

  assert.deepEqual(await loadContent(editableContent.programs), program('bundled'));
  bundledReady = false;
  await assert.rejects(loadContent(editableContent.programs), /503/);
  publishedReady = true;
  assert.deepEqual(await loadContent(editableContent.programs), program('published'));
});

test('invalidation refreshes the publication index and cached documents', async (context) => {
  let published;
  let requests = 0;
  mockContent(context, (query) => {
    if (query.get('select') === 'dataset') return json(published ? [{ dataset: 'programs' }] : []);
    requests++;
    return json([{ document: program(published) }]);
  }, () => json(program('bundled')));

  assert.equal((await getPrograms())[0].id, 'bundled');
  published = 'new';
  invalidateContentCache();
  assert.equal((await getPrograms())[0].id, 'new');
  assert.equal((await getPrograms())[0].id, 'new');
  assert.equal(requests, 1);

  published = 'updated';
  invalidateContentCache();
  assert.equal((await getPrograms())[0].id, 'updated');
  assert.equal(requests, 2);
});

test('an obsolete request cannot evict newer content after invalidation', async (context) => {
  let rejectOldIndex;
  let indexCalls = 0;
  mockContent(context, (query) => {
    if (query.get('select') !== 'dataset') return json([{ document: program('fresh') }]);
    indexCalls++;
    if (indexCalls === 1) return new Promise((_, reject) => { rejectOldIndex = reject; });
    return json([{ dataset: 'programs' }]);
  }, (path) => json(path === editableContent.programs ? program('bundled') : { items: [] }));

  const stale = loadContent(editableContent.programs);
  invalidateContentCache();
  assert.deepEqual(await loadContent(editableContent.programs), program('fresh'));
  rejectOldIndex(new TypeError('Old request failed'));
  assert.deepEqual(await stale, program('bundled'));
  assert.deepEqual(await loadContent(editableContent.programs), program('fresh'));
  await loadContent(editableContent.universities);
  assert.equal(indexCalls, 2);
});
