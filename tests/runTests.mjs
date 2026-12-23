// tests/runTests.mjs
import { register } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

register('./esmLoader.mjs', import.meta.url);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

function matchesSimpleSelector(element, selector) {
  let rest = selector.trim();

  if (!rest) {
    return false;
  }

  let checkDisabledNot = false;

  if (rest.endsWith(':not([disabled])')) {
    checkDisabledNot = true;
    rest = rest.slice(0, -':not([disabled])'.length);
  }

  if (checkDisabledNot && element.disabled) {
    return false;
  }

  const parts = rest.match(/(?:^[a-zA-Z0-9_-]+)|(?:\.[a-zA-Z0-9_-]+)|(?:#[a-zA-Z0-9_-]+)/g);

  if (!parts || parts.join('') !== rest) {
    return false;
  }

  for (const part of parts) {
    if (part.startsWith('.')) {
      if (!element.classList.contains(part.slice(1))) {
        return false;
      }
    } else if (part.startsWith('#')) {
      if (element.id !== part.slice(1)) {
        return false;
      }
    } else if (element.tagName !== part.toUpperCase()) {
      return false;
    }
  }

  return true;
}

function findDescendants(root, parts, depth = 0) {
  const results = [];
  const target = parts[depth];

  for (const child of root.children) {
    if (matchesSimpleSelector(child, target)) {
      if (depth === parts.length - 1) {
        results.push(child);
      } else {
        results.push(...findDescendants(child, parts, depth + 1));
      }
    }

    results.push(...findDescendants(child, parts, depth));
  }

  return results;
}

function querySelectorAllInRoot(root, selectorList) {
  const seen = new Set();
  const matches = [];

  for (const rawSelector of selectorList.split(',')) {
    const parts = rawSelector.trim().split(/\s+/).filter(Boolean);

    if (!parts.length) {
      continue;
    }

    for (const node of findDescendants(root, parts)) {
      if (!seen.has(node)) {
        seen.add(node);
        matches.push(node);
      }
    }
  }

  return matches;
}

class FakeHTMLElement {
  constructor(tagName) {
    this.tagName = String(tagName || 'div').toUpperCase();
    this._classes = new Set();
    this.id = '';
    this.type = '';
    this.value = '';
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.dataset = {};
    this.style = {};
    this.attributes = {};
    this.children = [];
    this.parentNode = null;
    this.isConnected = false;
    this._listeners = new Map();
    this.classList = {
      add: (...names) => {
        for (const name of names) {
          if (name) {
            this._classes.add(name);
          }
        }
      },
      remove: (...names) => {
        for (const name of names) {
          this._classes.delete(name);
        }
      },
      contains: (name) => this._classes.has(name),
      toggle: (name, force) => {
        if (force === undefined) {
          if (this._classes.has(name)) {
            this._classes.delete(name);
            return false;
          }
          this._classes.add(name);
          return true;
        }
        if (force) {
          this._classes.add(name);
          return true;
        }
        this._classes.delete(name);
        return false;
      },
    };
  }

  get className() {
    return Array.from(this._classes).join(' ');
  }

  set className(value) {
    this._classes = new Set(
      String(value || '')
        .split(/\s+/)
        .filter(Boolean)
    );
  }

  setAttribute(name, value) {
    const normalized = String(value);
    this.attributes[name] = normalized;
    if (name === 'id') {
      this.id = normalized;
    } else if (name === 'class') {
      this.className = normalized;
    } else if (name === 'disabled') {
      this.disabled = true;
    }
  }

  getAttribute(name) {
    if (name === 'id') return this.id || null;
    if (name === 'class') return this.className || null;
    return Object.prototype.hasOwnProperty.call(this.attributes, name)
      ? this.attributes[name]
      : null;
  }

  appendChild(child) {
    if (child.parentNode) {
      child.remove();
    }
    child.parentNode = this;
    this.children.push(child);

    if (this.isConnected) {
      const connect = (node) => {
        node.isConnected = true;
        node.children.forEach(connect);
      };
      connect(child);
    }

    return child;
  }

  remove() {
    if (this.parentNode) {
      this.parentNode.children = this.parentNode.children.filter(
        (child) => child !== this
      );
      this.parentNode = null;
    }

    const disconnect = (node) => {
      node.isConnected = false;
      node.children.forEach(disconnect);
    };
    disconnect(this);
  }

  getElementsByTagName(tagName) {
    const target = String(tagName || '').toUpperCase();
    const results = [];

    const visit = (node) => {
      for (const child of node.children) {
        if (target === '*' || child.tagName === target) {
          results.push(child);
        }
        visit(child);
      }
    };

    visit(this);
    return results;
  }

  querySelectorAll(selector) {
    return querySelectorAllInRoot(this, selector);
  }

  querySelector(selector) {
    return querySelectorAllInRoot(this, selector)[0] || null;
  }

  addEventListener(type, listener) {
    if (!this._listeners.has(type)) {
      this._listeners.set(type, []);
    }
    this._listeners.get(type).push(listener);
  }

  removeEventListener(type, listener) {
    if (!this._listeners.has(type)) {
      return;
    }
    this._listeners.set(
      type,
      this._listeners.get(type).filter((entry) => entry !== listener)
    );
  }

  dispatchEvent(event) {
    const listeners = this._listeners.get(event.type) || [];
    for (const listener of [...listeners]) {
      listener.call(this, event);
    }
    return true;
  }

  click() {
    this.dispatchEvent({
      type: 'click',
      target: this,
      currentTarget: this,
      preventDefault() {},
    });
  }

  focus() {
    if (this.isConnected) {
      globalThis.document.activeElement = this;
    }
  }
}

function findById(root, id) {
  for (const child of root.children) {
    if (child.id === id) {
      return child;
    }
    const nested = findById(child, id);
    if (nested) {
      return nested;
    }
  }
  return null;
}

function setupBrowserGlobals() {
  const body = new FakeHTMLElement('body');
  body.isConnected = true;
  const docListeners = new Map();

  globalThis.HTMLElement = FakeHTMLElement;

  if (typeof globalThis.Event !== 'function') {
    globalThis.Event = class Event {
      constructor(type, init = {}) {
        this.type = type;
        this.cancelable = Boolean(init.cancelable);
      }
      preventDefault() {}
    };
  }

  if (typeof globalThis.KeyboardEvent !== 'function') {
    globalThis.KeyboardEvent = class KeyboardEvent extends globalThis.Event {
      constructor(type, init = {}) {
        super(type, init);
        this.key = init.key || '';
      }
    };
  }

  globalThis.document = {
    body,
    activeElement: null,
    createElement: (tag) => new FakeHTMLElement(tag),
    getElementById: (id) => findById(body, id),
    querySelector: (selector) => body.querySelector(selector),
    querySelectorAll: (selector) => body.querySelectorAll(selector),
    addEventListener: (type, listener) => {
      if (!docListeners.has(type)) {
        docListeners.set(type, []);
      }
      docListeners.get(type).push(listener);
    },
    removeEventListener: (type, listener) => {
      if (!docListeners.has(type)) {
        return;
      }
      docListeners.set(
        type,
        docListeners.get(type).filter((entry) => entry !== listener)
      );
    },
    dispatchEvent: (event) => {
      const listeners = docListeners.get(event.type) || [];
      for (const listener of [...listeners]) {
        listener(event);
      }
      return true;
    },
  };

  const storage = new Map();
  globalThis.sessionStorage = {
    getItem: (key) => (storage.has(key) ? storage.get(key) : null),
    setItem: (key, value) => storage.set(key, String(value)),
    removeItem: (key) => storage.delete(key),
    clear: () => storage.clear(),
  };
}

function verifyManifest() {
  const manifestPath = path.join(repoRoot, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  if (!Array.isArray(manifest.icons) || !manifest.icons.length) {
    throw new Error('manifest.json must define icons');
  }

  for (const icon of manifest.icons) {
    const iconPath = path.join(repoRoot, icon.src);

    if (!fs.existsSync(iconPath)) {
      throw new Error(`Missing manifest icon file: ${icon.src}`);
    }

    const buffer = fs.readFileSync(iconPath);

    if (buffer.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
      throw new Error(`Manifest icon is not a valid PNG: ${icon.src}`);
    }

    const width = buffer.readUInt32BE(16);
    const height = buffer.readUInt32BE(20);
    const actualSize = `${width}x${height}`;

    if (icon.sizes !== actualSize) {
      throw new Error(
        `Manifest icon ${icon.src} declares sizes="${icon.sizes}", but PNG is ${actualSize}`
      );
    }
  }
}

function verifyServiceWorkerAppShell() {
  const swPath = path.join(repoRoot, 'service-worker.js');
  const swSource = fs.readFileSync(swPath, 'utf8');
  const match = swSource.match(/const APP_SHELL = \[([\s\S]*?)\];/);

  if (!match) {
    throw new Error('Could not locate APP_SHELL array in service-worker.js');
  }

  const entries = Array.from(match[1].matchAll(/'([^']+)'/g), (m) => m[1]);

  if (!entries.length) {
    throw new Error('APP_SHELL in service-worker.js is empty');
  }

  for (const entry of entries) {
    if (entry === './') {
      continue;
    }

    const relative = entry.replace(/^\.\//, '');
    const assetPath = path.join(repoRoot, relative);

    if (!fs.existsSync(assetPath)) {
      throw new Error(`Missing APP_SHELL asset on disk: ${entry}`);
    }
  }
}

const SUITES = [
  'rosterParserTests.js',
  'directPrerequisiteParserTests.js',
  'indirectPrerequisiteParserTests.js',
  'prerequisiteDataUtilsTests.js',
  'resultsModelTests.js',
  'studentMessageTests.js',
  'workflowRulesTests.js',
  'diagnosticsTests.js',
  'wideTableSupportTests.js',
  'uiControlsTests.js',
];

async function main() {
  setupBrowserGlobals();
  let failures = 0;

  for (const suiteFile of SUITES) {
    const resultEl = globalThis.document.createElement('p');
    resultEl.id = 'testResults';
    globalThis.document.body.appendChild(resultEl);

    try {
      const suiteUrl = pathToFileURL(path.join(__dirname, suiteFile)).href;
      await import(suiteUrl);

      if (resultEl.dataset.status !== 'passed') {
        throw new Error(resultEl.textContent || 'Suite did not mark status="passed"');
      }

      console.log(`PASS  ${suiteFile}`);
    } catch (error) {
      failures += 1;
      console.error(`FAIL  ${suiteFile}: ${error.message}`);
    } finally {
      resultEl.remove();
    }
  }

  for (const [label, checkFn] of [
    ['manifest.json', verifyManifest],
    ['service-worker.js APP_SHELL', verifyServiceWorkerAppShell],
  ]) {
    try {
      checkFn();
      console.log(`PASS  ${label}`);
    } catch (error) {
      failures += 1;
      console.error(`FAIL  ${label}: ${error.message}`);
    }
  }

  if (failures > 0) {
    console.error(`\n${failures} check(s) failed.`);
    process.exit(1);
  }

  console.log(`\nAll ${SUITES.length} test suites and 2 asset checks passed.`);
}

await main();
