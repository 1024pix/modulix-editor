import LocalBackup from './LocalBackup.js';
import UserPreferences from './UserPreferences.js';
import { applyJsonEditorCopyUuidPatch } from './json-editor-copy-uuid-patch.js';
import * as monaco from 'monaco-editor';
import editorWorker from 'monaco-editor/editor/editor.worker?worker';
import jsonWorker from 'monaco-editor/language/json/json.worker?worker';

applyJsonEditorCopyUuidPatch();

self.MonacoEnvironment = {
  getWorker(_, label) {
    if (label === 'json') return new jsonWorker();
    return new editorWorker();
  },
};

const schema = await loadModuleSchema();
if (schema) {
  init(schema);
} else {
  window.alert('Erreur : Impossible de charger le schéma des modules');
}

function init(schema) {
  const tooltipTriggerList = document.querySelectorAll('[data-tooltip]');
  [...tooltipTriggerList].map(
    (el) =>
      new bootstrap.Tooltip(el, {
        placement: 'bottom',
        trigger: 'hover',
        title: el.dataset.tooltip,
      }),
  );

  const element = document.getElementById('editor_holder');
  const jsonOutputContainer = document.getElementById('json_output');
  const loadingOverlay = document.getElementById('loading-overlay');

  function setValueWithLoadingOverlay(setEditorValue) {
    loadingOverlay.hidden = false;

    const waitForThreadToBeAvailable = requestAnimationFrame;

    waitForThreadToBeAvailable(() => {
      setEditorValue();
      loadingOverlay.hidden = true;
    });
  }

  monaco.json.jsonDefaults.setDiagnosticsOptions({
    validate: true,
    schemas: [
      {
        uri: 'inmemory://modulix/module-schema.json',
        fileMatch: ['module.json'],
        schema,
      },
    ],
    schemaValidation: 'error',
  });

  const model = monaco.editor.createModel(
    '',
    'json',
    monaco.Uri.parse('inmemory://modulix/module.json'),
  );

  const monacoEditor = monaco.editor.create(jsonOutputContainer, {
    model,
    theme: 'vs',
    automaticLayout: true,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    fontSize: 13,
    fontFamily: "'SF Mono', 'Fira Code', 'Consolas', monospace",
    wordWrap: 'wordWrapColumn',
    wordWrapColumn: 60,
    unicodeHighlight: {
      ambiguousCharacters: false,
      invisibleCharacters: false,
      nonBasicASCII: false,
    },
  });

  window.monacoEditor = monacoEditor;

  Jodit.defaultOptions.toolbarAdaptive = false;
  Jodit.defaultOptions.buttons =
    'paragraph,|,bold,italic,strikethrough,link,eraser,|,ul,ol,|,hr,|,source';
  Jodit.defaultOptions.controls.paragraph.list = {
    p: 'Paragraph',
    h4: 'Heading 4',
    h5: 'Heading 5',
    blockquote: 'Quote',
    code: 'Source code',
  };
  Jodit.defaultOptions.controls.ul.list = null;
  Jodit.defaultOptions.controls.ol.list = null;
  Jodit.defaultOptions.enter = 'p';
  Jodit.defaultOptions.defaultMode = 3;
  Jodit.defaultOptions.useSplitMode = true;
  Jodit.defaultOptions.askBeforePasteHTML = false;
  Jodit.defaultOptions.defaultActionOnPaste = Jodit.constants.INSERT_ONLY_TEXT;


  // Header template configuration
  const sectionItems =   schema.properties.sections.items;
  const grainItems = sectionItems.properties.grains.items;
  const componentsItems = grainItems.properties.components.items;

  schema.format = 'categories';
  sectionItems.headerTemplate = 'section #{{i0}} - {{ self.type }}';
  grainItems.headerTemplate = 'grain #{{i0}} - {{ self.title }}';

  // Add header templates for component items (element and stepper)
  componentsItems.headerTemplate =
    'component #{{i0}} - {{ self.type }} {{self.element.type}}';

  // Hide single-value type fields in components (redundant with the oneOf selection)
  componentsItems.oneOf[0].properties.type.options = { hidden: true };
  componentsItems.oneOf[1].properties.type.options = { hidden: true };

  // Header templates for steps and their elements
  const stepItems = componentsItems.oneOf[1].properties.steps.items;
  stepItems.headerTemplate = 'step #{{i0}}';
  stepItems.properties.elements.items.headerTemplate =
    'element #{{i0}} - {{ self.type }}';

  // Force text element in top of list
  componentsItems.oneOf[0].properties.element.oneOf.sort(sortTextElementFirst);
  stepItems.properties.elements.items.oneOf.sort(
    sortTextElementFirst,
  );

  grainItems.options = {
    collapsed: true,
  };
  sectionItems.options = {
    collapsed: true,
  };

  schema.properties.shortId.default = generateId();
  schema.properties.shortId.readonly = true;

  schema.properties.visibility.default = 'public';
  schema.properties.visibility.readonly = true;

  // User preference: hide UUID ids in the form (values stay in the module)
  const preferences = UserPreferences.load();
  const hideUuidIdsButton = document.querySelector('#hide-uuid-ids-button');
  applyHideUuidIdsPreference(preferences.hideUuidIds);
  hideUuidIdsButton.addEventListener('click', () => {
    preferences.hideUuidIds = !preferences.hideUuidIds;
    UserPreferences.save(preferences);
    applyHideUuidIdsPreference(preferences.hideUuidIds);
  });

  function applyHideUuidIdsPreference(hideUuidIds) {
    element.classList.toggle('hide-uuid-ids', hideUuidIds);
    hideUuidIdsButton.classList.toggle('active', hideUuidIds);
    hideUuidIdsButton.setAttribute('aria-pressed', String(hideUuidIds));
  }


  const editor = new JSONEditor(element, {
    schema,
    theme: 'bootstrap5',
    iconlib: 'fontawesome5',
    no_additional_properties: false,
    disable_edit_json: true,
    disable_properties: true,
    disable_array_reorder: false,
    enable_array_copy: true,
    form_name_root: 'Module',
    show_errors: 'always'
  });

  const previewButton = document.querySelector('#preview-button');
  let previewWindow;
  previewButton.addEventListener('click', () => {
    const moduleContent = editor.getValue();
    const windowName = `modulix-preview-${moduleContent.id}`;
    previewWindow = window.open(
      'https://app.integration.pix.fr/modules/preview',
      windowName,
    );
  });

  const isWindowOpenedFromPixEditor = window.opener !== null;
  const isReloadedAfterReset = sessionStorage.getItem('isReloadedAfterReset') === 'true';
  sessionStorage.removeItem('isReloadedAfterReset');
  let pixEditorModuleContent;
  const updateEditorDialog = document.getElementById('update-editor-dialog');
  if (isWindowOpenedFromPixEditor && !isReloadedAfterReset) {
    window.opener.postMessage(
      { from: 'modulix-editor', message: 'ready' },
      '*',
    );
  }

  window.addEventListener('message', (event) => {
    if (
      event.data?.from === 'pix-app' &&
      event.data?.message === 'Ready to receive content !'
    ) {
      const moduleContent = editor.getValue();
      sendDataForPreview(previewWindow, moduleContent);
    }

    if (event.data?.from === 'pix-editor' && event.data?.moduleContent) {
      pixEditorModuleContent = event.data.moduleContent;
      updateEditorDialog.showModal();
    }
  });

  const jsonOutputPane = document.querySelector('#json-output-pane');
  const toggleCodeButton = document.querySelector('#toggle-json-button');
  let jsonOutputPaneDisplayed = false;
  toggleCodeButton.addEventListener('click', () => {
    jsonOutputPaneDisplayed = !jsonOutputPaneDisplayed;
    jsonOutputPane.style.display = jsonOutputPaneDisplayed ? 'block' : 'none';
  });

  const copyJsonButton = document.querySelector('#copy-json-button');
  copyJsonButton.addEventListener('click', () => {
    navigator.clipboard.writeText(monacoEditor.getValue()).then(() => {
      copyJsonButton.innerHTML =
        '<span class="fa fa-check me-1"></span> Copié !';
      setTimeout(() => {
        copyJsonButton.innerHTML =
          '<span class="fa fa-copy me-1"></span> Copier';
      }, 2000);
    });
  });

  const downloadButton = document.querySelector('#download-json-button');
  downloadButton.addEventListener('click', () => {
    const downloadLink = document.createElement('a');
    const json = editor.getValue();
    const jsonContent = JSON.stringify(json, null, 2);
    downloadLink.setAttribute(
      'href',
      'data:application/json;charset=utf-8,' + encodeURIComponent(jsonContent),
    );
    downloadLink.setAttribute('download', `${json.slug}.json`);

    downloadLink.style.display = 'none';
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
  });

  const resetButton = document.querySelector('#reset-button');
  resetButton.addEventListener('click', () => {
    if (
      window.confirm(
        'Voulez-vous vraiment réinitialiser le module ? Toutes les modifications seront perdues.',
      )
    ) {
      LocalBackup.delete();
      sessionStorage.setItem("isReloadedAfterReset", "true");
      window.location.reload();
    }
  });

  const documentationButton = document.querySelector(
    '#display-documentation-button',
  );
  let documentationWindow;
  documentationButton.addEventListener('click', () => {
    documentationWindow = window.open(`cheatsheet`, '_blank');
  });

  const formatButton = document.getElementById('format-button');
  formatButton.addEventListener('click', () => {
    let jsonValue = JSON.stringify(editor.getValue());
    jsonValue = jsonValue.replaceAll(
      / (\u00a9|\u00ae|[\u2000-\u3300]|\ud83c[\ud000-\udfff]|\ud83d[\ud000-\udfff]|\ud83e[\ud000-\udfff])/g,
      ' $1',
    );
    jsonValue = jsonValue.replaceAll(/ ([;?!])/g, ' $1');
    jsonValue = jsonValue.replaceAll(/(«) | ([»:])/g, '$1 $2');
    jsonValue = jsonValue.replaceAll(/<p><br><\/p>/g, '');
    jsonValue = jsonValue.replaceAll(/\\n/g, '');
    jsonValue = jsonValue.replaceAll(/'/g, '’');

    const output = JSON.parse(jsonValue);
    monacoEditor.setValue(JSON.stringify(output, null, 2));
    editor.setValue(output);
  });

  const collapseAllButton = document.getElementById('collapse-all-button');
  collapseAllButton.addEventListener('click', () => {
    const grainCollapseButtons = document.querySelectorAll(
      '#sections .card-title.level-5 button[title="Collapse"]',
    );
    const sectionCollapseButtons = document.querySelectorAll(
      '#sections .card-title.level-3 button[title="Collapse"]',
    );
    for (const button of [...grainCollapseButtons, ...sectionCollapseButtons]) {
      button.click();
    }
  });

  const editorDialogValidateButton = document.getElementById(
    'editor-dialog-confirm-button',
  );
  editorDialogValidateButton.addEventListener('click', () => {
    editor.setValue(pixEditorModuleContent);
    updateEditorDialog.close();
  })

  editor.on('change', () => {
    const newJson = JSON.stringify(editor.getValue(), null, 2);
    if (newJson !== monacoEditor.getValue()) {
      monacoEditor.setValue(newJson);
    }

    LocalBackup.save(editor.getValue());
    const moduleContent = editor.getValue();
    sendDataForPreview(previewWindow, moduleContent);
  });

  monacoEditor.onDidBlurEditorText(() => {
    try {
      const value = JSON.parse(monacoEditor.getValue());
      setValueWithLoadingOverlay(() => editor.setValue(value));
    } catch (error) {
      console.error(error);
    }
  });

  editor.on('ready', () => {
    const schema = LocalBackup.load();
    if (schema) {
      setValueWithLoadingOverlay(() => editor.setValue(schema));
    }

    document.querySelectorAll('#editor_holder [title]').forEach((el) => {
      new bootstrap.Tooltip(el, { placement: 'top', trigger: 'hover' });
    });
  });
}

function dec2hex(dec) {
  return dec.toString(16).padStart(2, '0');
}

function generateId() {
  const arr = new Uint8Array((8 || 40) / 2);
  window.crypto.getRandomValues(arr);
  return Array.from(arr, dec2hex).join('');
}

/**
 * Send module content to Pix App preview
 * @param moduleContent
 * @param previewWindow
 */
function sendDataForPreview(previewWindow, moduleContent) {
  previewWindow?.postMessage({ from: 'modulix-editor', moduleContent }, '*');
}

function sortTextElementFirst(elementA, elementB) {
  if (elementA.title === 'text' && elementB.title !== 'text') {
    return -1;
  } else if (elementB.title === 'text' && elementA.title !== 'text') {
    return 1;
  }
  return 0; // keep the original order for other elements
}

async function loadModuleSchema() {
  const moduleSchemaPath = '/api/module-schema/module-json-schema.json';

  const pixEditorIntegrationBaseUrl = `https://editor.integration.pix.fr`;
  const pixEditorProductionBaseUrl = `https://editor.pix.fr`;
  const pixEditorLocalhostBaseUrl = `http://localhost:${import.meta.env.VITE_API_PORT}`;

  const schemaUrls = [
    `${pixEditorProductionBaseUrl}${moduleSchemaPath}`,
    `${pixEditorIntegrationBaseUrl}${moduleSchemaPath}`,
  ];

  if (import.meta.env.DEV) {
    schemaUrls.unshift(`${pixEditorLocalhostBaseUrl}${moduleSchemaPath}`);
  }

  let schema;
  while (!schema && schemaUrls.length > 0) {
    const useCacheIfEtagMatches = { cache: 'no-cache' };
    try {
      const response = await fetch(schemaUrls.shift(), useCacheIfEtagMatches);
      if (!response.ok) {
        throw new Error(`invalid status code ${response.status}`);
      }
      schema = await response.json();
    } catch (err) {
      console.error('Error fetching JSON Schema from Pix API:', err.message);
    }
  }
  return schema;
}
