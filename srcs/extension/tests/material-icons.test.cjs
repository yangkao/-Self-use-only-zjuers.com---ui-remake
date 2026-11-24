const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('existing navigation icon keys render the approved Material geometry', () => {
  const context = vm.createContext({chrome: {runtime: {getURL: name => name}}});
  for (const file of ['navigation-core.js', 'ui/icons.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context);
  }
  const {HomeIcons, HomeNavigation} = context;
  for (const key of HomeNavigation.icons) {
    if (['eagle', 'cc98', 'cc98Top'].includes(key)) continue;
    const markup = HomeIcons.svg(key);
    assert.match(markup, /data-material-symbol="\w+"/, key);
    assert.match(markup, /<path[^>]+d="[^"]+"/, key);
    assert.doesNotMatch(markup, /<image\b/, key);
  }
  assert.match(HomeIcons.svg('schedule'), /data-material-symbol="calendar_month"/);
  assert.match(HomeIcons.svg('clock'), /data-material-symbol="schedule"/);
  assert.match(HomeIcons.svg('exam'), /data-material-symbol="fact_check"/);
});
