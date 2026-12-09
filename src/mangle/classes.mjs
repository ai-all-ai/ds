import fs from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'acorn';
import { DomUtils, parseDocument } from 'htmlparser2';
import postcss from 'postcss';
import selectorParser from 'postcss-selector-parser';
import { listFiles, relativePosix } from '../files.mjs';

const SHORT_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

function tokens(value) {
  return value.split(/[\t\n\f\r ]+/).filter(Boolean);
}

function matchesPattern(value, pattern) {
  const escaped = pattern
    .replace(/[|\\{}()[\]^$+?.]/g, '\\$&')
    .replaceAll('*', '.*');
  return new RegExp(`^${escaped}$`).test(value);
}

function parseCss(css) {
  return postcss.parse(css);
}

function selectorClasses(selector, protectedClasses = new Set()) {
  const classes = new Set();
  selectorParser((root) => {
    root.walkClasses((node) => {
      classes.add(node.value);
      let parent = node.parent;
      while (parent) {
        if (
          parent.type === 'pseudo' &&
          [':global', ':deep', '::v-deep', ':slotted', '::v-slotted'].includes(
            parent.value,
          )
        ) {
          protectedClasses.add(node.value);
          break;
        }
        parent = parent.parent;
      }
    });
    root.walkAttributes((node) => {
      if (node.attribute === 'class' && node.operator === '~=' && node.value) {
        classes.add(node.value);
      }
    });
  }).processSync(selector);
  return classes;
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') visit(node);
  for (const [key, value] of Object.entries(node)) {
    if (key === 'start' || key === 'end' || key === 'loc') continue;
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

function staticClassReferences(source, candidates) {
  const referenced = new Set();
  const imports = new Set();
  let dynamicClassAccess = false;
  let ast;
  try {
    ast = parse(source, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      allowReturnOutsideFunction: true,
    });
  } catch {
    return {
      referenced: new Set(candidates),
      imports,
      dynamicClassAccess: true,
    };
  }
  walk(ast, (node) => {
    if (
      (node.type === 'ImportDeclaration' ||
        node.type === 'ExportNamedDeclaration' ||
        node.type === 'ExportAllDeclaration') &&
      typeof node.source?.value === 'string'
    )
      imports.add(node.source.value);
    if (node.type === 'ImportExpression' && node.source.type === 'Literal') {
      imports.add(node.source.value);
    }
    if (
      node.type === 'AssignmentExpression' &&
      node.left.type === 'MemberExpression' &&
      (node.left.computed
        ? node.left.property.value
        : node.left.property.name) === 'className'
    ) {
      if (
        node.right.type === 'Literal' &&
        typeof node.right.value === 'string'
      ) {
        for (const name of tokens(node.right.value)) {
          if (candidates.has(name)) referenced.add(name);
        }
      } else {
        dynamicClassAccess = true;
      }
    }
    if (
      node.type !== 'CallExpression' ||
      node.callee.type !== 'MemberExpression'
    )
      return;
    const property = node.callee.computed
      ? node.callee.property.type === 'Literal'
        ? node.callee.property.value
        : null
      : node.callee.property.name;
    const object = node.callee.object;
    const isClassList =
      object.type === 'MemberExpression' &&
      (object.computed ? object.property.value : object.property.name) ===
        'classList';
    const isSelectorApi = [
      'querySelector',
      'querySelectorAll',
      'matches',
      'closest',
    ].includes(property);
    const isClassListApi =
      isClassList &&
      ['add', 'remove', 'toggle', 'contains', 'replace'].includes(property);
    if (!isSelectorApi && !isClassListApi) return;
    for (const argument of node.arguments) {
      if (argument.type !== 'Literal' || typeof argument.value !== 'string') {
        dynamicClassAccess = true;
        continue;
      }
      if (isSelectorApi) {
        try {
          for (const name of selectorClasses(argument.value)) {
            if (candidates.has(name)) referenced.add(name);
          }
        } catch {
          dynamicClassAccess = true;
        }
      } else {
        for (const name of tokens(argument.value)) {
          if (candidates.has(name)) referenced.add(name);
        }
      }
    }
  });
  return { referenced, imports, dynamicClassAccess };
}

function localAssetPath(
  outputDir,
  relativePage,
  value,
  availableFiles,
  extension = /\.(?:m?js|cjs)$/i,
) {
  try {
    const url = new URL(value, `https://ds.invalid/${relativePage}`);
    if (url.origin !== 'https://ds.invalid') return null;
    const pathname = decodeURIComponent(url.pathname);
    const relative = path.posix.normalize(
      pathname.startsWith('/')
        ? pathname.slice(1)
        : path.posix.join(path.posix.dirname(relativePage), pathname),
    );
    if (relative.startsWith('../') || !extension.test(relative)) return null;
    const absolute = path.join(outputDir, ...relative.split('/'));
    return availableFiles.has(absolute) ? absolute : null;
  } catch {
    return null;
  }
}

function shortName(index) {
  const base = SHORT_ALPHABET.length;
  let value = index;
  let result = '';
  do {
    result = SHORT_ALPHABET[value % base] + result;
    value = Math.floor(value / base) - 1;
  } while (value >= 0);
  return result;
}

function addStyles(document, allClasses, inlineClasses, globallyProtected) {
  const styles = DomUtils.findAll(
    (node) => node.name === 'style',
    document.children,
  );
  for (const style of styles) {
    const css = style.children.map((node) => node.data ?? '').join('');
    const root = parseCss(css);
    root.walkRules((rule) => {
      for (const name of selectorClasses(rule.selector, globallyProtected)) {
        allClasses.add(name);
        inlineClasses.add(name);
      }
    });
  }
  return styles;
}

// Renames private CSS classes across the pages and styles of a static output.
// context.hydration: 'islands' (Astro: only pages with astro-island count as
// hydrated) or 'scripts' (other generators: a page that loads or inlines
// JavaScript counts as hydrated, because client code may rebuild its markup
// from the original class names; config.scriptedPages 'analyze' turns this off).
export async function mangleClasses(outputDir, config = {}, context = {}) {
  const mode = config.mode ?? 'safe';
  if (!['safe', 'advanced', 'aggressive', 'audit'].includes(mode)) {
    throw new Error(`Unknown class-mangling mode: ${mode}`);
  }
  const enabled = config.classes === true;
  const externalCss = config.externalCss === true;
  const protectScripted =
    context.hydration === 'scripts' && config.scriptedPages !== 'analyze';
  const prefixes = config.privatePrefixes ?? [];
  const preserve = config.preserve ?? [];
  const files = await listFiles(outputDir);
  const availableFiles = new Set(files);
  const integrityCss = new Set();
  const htmlFiles = files.filter((file) => /\.html?$/i.test(file));
  const cssFiles = files.filter((file) => file.endsWith('.css'));
  const documents = new Map();
  const inlineStyles = new Map();
  const allClasses = new Set();
  const htmlClasses = new Set();
  const inlineClasses = new Set();
  const externalClasses = new Set();
  const pageInfo = new Map();
  const candidates = new Set();
  const protectedReasons = new Map();
  const dynamicPages = [];
  const globallyProtected = new Set();
  const frequencies = new Map();
  let dynamicClassAccess = false;

  for (const file of htmlFiles) {
    const document = parseDocument(await fs.readFile(file, 'utf8'));
    documents.set(file, document);
    const styles = addStyles(
      document,
      allClasses,
      inlineClasses,
      globallyProtected,
    );
    inlineStyles.set(file, styles);
    const islands = DomUtils.findAll(
      (node) => node.name === 'astro-island',
      document.children,
    );
    const pageClasses = new Set();
    DomUtils.findAll((node) => node.attribs?.class, document.children).forEach(
      ({ attribs }) => {
        for (const name of tokens(attribs.class)) {
          allClasses.add(name);
          htmlClasses.add(name);
          pageClasses.add(name);
          frequencies.set(name, (frequencies.get(name) ?? 0) + 1);
        }
      },
    );
    const scripts = [];
    for (const node of DomUtils.findAll(
      (entry) => entry.name === 'script',
      document.children,
    )) {
      const type = node.attribs.type;
      if (
        type &&
        !['module', 'text/javascript', 'application/javascript'].includes(type)
      )
        continue;
      if (node.attribs.src) scripts.push({ src: node.attribs.src });
      else
        scripts.push({
          inline: node.children.map((child) => child.data ?? '').join(''),
        });
    }
    for (const node of DomUtils.findAll(
      (entry) => entry.name === 'link',
      document.children,
    )) {
      if (
        tokens(node.attribs.rel ?? '').includes('modulepreload') &&
        node.attribs.href
      ) {
        scripts.push({ src: node.attribs.href });
      }
    }
    const relativePageFile = relativePosix(outputDir, file);
    for (const node of DomUtils.findAll(
      (entry) =>
        entry.name === 'link' &&
        tokens(entry.attribs.rel ?? '').includes('stylesheet') &&
        entry.attribs.integrity &&
        entry.attribs.href,
      document.children,
    )) {
      const local = localAssetPath(
        outputDir,
        relativePageFile,
        node.attribs.href,
        availableFiles,
        /\.css$/i,
      );
      if (local) integrityCss.add(local);
    }
    pageInfo.set(file, {
      classes: pageClasses,
      hydrated: islands.length > 0 || (protectScripted && scripts.length > 0),
      scripts,
    });
  }

  const classesInCssFile = new Map();
  for (const file of cssFiles) {
    const root = parseCss(await fs.readFile(file, 'utf8'));
    const inFile = new Set();
    root.walkRules((rule) => {
      for (const name of selectorClasses(rule.selector, globallyProtected)) {
        allClasses.add(name);
        externalClasses.add(name);
        inFile.add(name);
      }
    });
    classesInCssFile.set(file, inFile);
  }

  for (const name of allClasses) {
    if (
      htmlClasses.has(name) &&
      (inlineClasses.has(name) || (externalCss && externalClasses.has(name))) &&
      prefixes.some((prefix) => name.startsWith(prefix))
    ) {
      candidates.add(name);
    }
  }

  for (const name of candidates) {
    if (preserve.some((pattern) => matchesPattern(name, pattern))) {
      protectedReasons.set(name, 'preserve pattern');
    } else if (globallyProtected.has(name)) {
      protectedReasons.set(name, 'global/deep/slotted selector contract');
    } else if (externalClasses.has(name)) {
      if (!externalCss) {
        protectedReasons.set(
          name,
          'external CSS requires hash-safe bundler integration',
        );
      } else if (
        [...integrityCss].some((file) => classesInCssFile.get(file)?.has(name))
      ) {
        protectedReasons.set(
          name,
          'stylesheet is pinned by an integrity attribute',
        );
      }
    }
  }

  for (const [htmlFile, info] of pageInfo) {
    const relativePage = relativePosix(outputDir, htmlFile);
    const queue = info.scripts.flatMap((script) => {
      if (script.inline !== undefined) return [];
      const local = localAssetPath(
        outputDir,
        relativePage,
        script.src,
        availableFiles,
      );
      return local ? [local] : [];
    });
    const visited = new Set();
    const referencedOnPage = new Set();
    let dynamicOnPage = false;
    for (const script of info.scripts.filter(
      (entry) => entry.inline !== undefined,
    )) {
      const result = staticClassReferences(script.inline, candidates);
      for (const name of result.referenced) referencedOnPage.add(name);
      if (result.dynamicClassAccess) dynamicOnPage = true;
    }
    while (queue.length) {
      const file = queue.pop();
      if (visited.has(file)) continue;
      visited.add(file);
      const result = staticClassReferences(
        await fs.readFile(file, 'utf8'),
        candidates,
      );
      for (const name of result.referenced) referencedOnPage.add(name);
      if (result.dynamicClassAccess) dynamicOnPage = true;
      const relativeFile = relativePosix(outputDir, file);
      for (const specifier of result.imports) {
        const imported = localAssetPath(
          outputDir,
          relativeFile,
          specifier,
          availableFiles,
        );
        if (imported && !visited.has(imported)) queue.push(imported);
      }
    }
    for (const name of referencedOnPage) {
      protectedReasons.set(name, 'referenced by page JavaScript');
    }
    if (info.hydrated) {
      for (const name of info.classes) {
        if (candidates.has(name))
          protectedReasons.set(name, 'present on a hydrated page');
      }
    }
    if (dynamicOnPage) {
      dynamicClassAccess = true;
      dynamicPages.push({
        path: relativePage,
        privateClasses: [...info.classes].filter((name) =>
          candidates.has(name),
        ),
      });
      for (const name of info.classes) {
        if (candidates.has(name)) {
          protectedReasons.set(
            name,
            'unresolved dynamic class or selector access',
          );
        }
      }
    }
  }
  const eligible = [...candidates]
    .filter((name) => !protectedReasons.has(name))
    .sort(
      (left, right) =>
        (frequencies.get(right) ?? 0) - (frequencies.get(left) ?? 0) ||
        (left < right ? -1 : left > right ? 1 : 0),
    );
  const reserved = new Set(allClasses);
  const mapping = new Map();
  let index = 0;
  for (const name of eligible) {
    let replacement;
    do replacement = shortName(index++);
    while (reserved.has(replacement));
    reserved.add(replacement);
    mapping.set(name, replacement);
  }

  let beforeBytes = 0;
  let afterBytes = 0;
  if (enabled && ['advanced', 'aggressive'].includes(mode)) {
    for (const [file, document] of documents) {
      const source = await fs.readFile(file, 'utf8');
      beforeBytes += Buffer.byteLength(source);
      DomUtils.findAll(
        (node) => node.attribs?.class,
        document.children,
      ).forEach(({ attribs }) => {
        attribs.class = tokens(attribs.class)
          .map((name) => mapping.get(name) ?? name)
          .join(' ');
      });
      for (const style of inlineStyles.get(file)) {
        const root = parseCss(
          style.children.map((node) => node.data ?? '').join(''),
        );
        root.walkRules((rule) => {
          rule.selector = selectorParser((selectors) => {
            selectors.walkClasses((node) => {
              node.value = mapping.get(node.value) ?? node.value;
            });
          }).processSync(rule.selector);
        });
        const css = root.toString();
        style.children = [
          { type: 'text', data: css, parent: style, prev: null, next: null },
        ];
      }
      const html = DomUtils.getOuterHTML(document);
      afterBytes += Buffer.byteLength(html);
      if (html !== source) await fs.writeFile(file, html);
    }
  }

  if (enabled && externalCss && ['advanced', 'aggressive'].includes(mode)) {
    for (const file of cssFiles) {
      if (integrityCss.has(file)) continue;
      const source = await fs.readFile(file, 'utf8');
      const root = parseCss(source);
      let touched = false;
      root.walkRules((rule) => {
        const next = selectorParser((selectors) => {
          selectors.walkClasses((node) => {
            const replacement = mapping.get(node.value);
            if (replacement) {
              node.value = replacement;
              touched = true;
            }
          });
        }).processSync(rule.selector);
        rule.selector = next;
      });
      if (!touched) continue;
      beforeBytes += Buffer.byteLength(source);
      const css = root.toString();
      afterBytes += Buffer.byteLength(css);
      await fs.writeFile(file, css);
    }
  }

  return {
    mode,
    enabled,
    renamed: Object.fromEntries(mapping),
    protected: Object.fromEntries(protectedReasons),
    dynamicClassAccess,
    dynamicPages,
    htmlFiles: htmlFiles.map((file) => relativePosix(outputDir, file)),
    beforeBytes,
    afterBytes,
    savedBytes: beforeBytes - afterBytes,
  };
}

// Kept for callers that import the original name.
export const mangleAstroClasses = (outputDir, config) =>
  mangleClasses(outputDir, config, { hydration: 'islands' });
