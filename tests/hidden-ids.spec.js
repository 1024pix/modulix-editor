import { test, expect } from '@playwright/test';
import { gotoEditor } from './support/test.js';

const LOCALSTORAGE_KEY = 'modulix-schema';
const PREFERENCES_LOCALSTORAGE_KEY = 'modulix-preferences';
const regExpForUUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

const MODULE_ID = '11111111-1111-4111-8111-111111111111';
const SECTION_ID = '22222222-2222-4222-8222-222222222222';
const GRAIN_ID = '33333333-3333-4333-8333-333333333333';
const TEXT_ELEMENT_ID = '44444444-4444-4444-8444-444444444444';
const QCU_ELEMENT_ID = '55555555-5555-4555-8555-555555555555';

const savedModule = {
  id: MODULE_ID,
  shortId: 'deadbeef',
  slug: 'module-ids-caches',
  title: 'Module avec ids cachés',
  isBeta: true,
  visibility: 'public',
  details: {
    image: 'https://example.net/image.svg',
    description: '<p>Description</p>',
    duration: 10,
    level: 'novice',
    objectives: ['<p>Objectif</p>'],
    tabletSupport: 'comfortable',
  },
  sections: [
    {
      id: SECTION_ID,
      type: 'blank',
      grains: [
        {
          id: GRAIN_ID,
          type: 'lesson',
          title: 'Grain',
          components: [
            {
              type: 'element',
              element: {
                id: TEXT_ELEMENT_ID,
                type: 'text',
                content: '<p>Texte</p>',
              },
            },
            {
              type: 'element',
              element: {
                id: QCU_ELEMENT_ID,
                type: 'qcu',
                instruction: '<p>Consigne</p>',
                hasShortProposals: false,
                proposals: [
                  {
                    id: '1',
                    content: '<p>Proposition 1</p>',
                    feedback: { state: '<p>Oui</p>', diagnosis: '<p>D</p>' },
                  },
                  {
                    id: '2',
                    content: '<p>Proposition 2</p>',
                    feedback: { state: '<p>Non</p>', diagnosis: '<p>D</p>' },
                  },
                ],
                solution: '1',
              },
            },
          ],
        },
      ],
    },
  ],
};

async function gotoEditorWithSavedModule(page) {
  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: LOCALSTORAGE_KEY, value: JSON.stringify(savedModule) },
  );
  await gotoEditor(page);
  await expect(page.locator('[name="Module[slug]"]')).toHaveValue(
    savedModule.slug,
  );
}

async function getContainersDisplay(page, schemaPath) {
  return page.$$eval(`[data-schemapath="${schemaPath}"]`, (elements) =>
    elements.map((element) => getComputedStyle(element).display),
  );
}

async function expectAllContainersHidden(page, schemaPath) {
  const displays = await getContainersDisplay(page, schemaPath);
  expect(displays, schemaPath).not.toHaveLength(0);
  expect(
    displays.every((display) => display === 'none'),
    schemaPath,
  ).toBe(true);
}

async function expectSomeContainerDisplayed(page, schemaPath) {
  const displays = await getContainersDisplay(page, schemaPath);
  expect(displays, schemaPath).not.toHaveLength(0);
  expect(
    displays.some((display) => display !== 'none'),
    schemaPath,
  ).toBe(true);
}

function getHideIdsButton(page) {
  return page.getByRole('button', { name: 'Masquer les ids' });
}

async function getSavedPreferences(page) {
  return page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)),
    PREFERENCES_LOCALSTORAGE_KEY,
  );
}

const UUID_ID_SCHEMA_PATHS = [
  'Module.id',
  'Module.sections.0.id',
  'Module.sections.0.grains.0.id',
  'Module.sections.0.grains.0.components.0.element.id',
  'Module.sections.0.grains.0.components.1.element.id',
];

async function getModuleFromJsonPane(page) {
  return JSON.parse(await page.evaluate(() => window.monacoEditor.getValue()));
}

test.describe('Ids UUID cachés dans le formulaire (comportement par défaut)', () => {
  test('l’id du module est caché mais présent dans le JSON', async ({
    page,
  }) => {
    await gotoEditor(page);

    await expect(page.locator('[data-schemapath="Module.id"]')).toBeHidden();

    await expect
      .poll(async () => (await getModuleFromJsonPane(page)).id)
      .toMatch(regExpForUUID);
  });

  test('les ids des sections, grains et éléments sont cachés', async ({
    page,
  }) => {
    await gotoEditorWithSavedModule(page);

    for (const schemaPath of UUID_ID_SCHEMA_PATHS) {
      await expectAllContainersHidden(page, schemaPath);
    }
  });

  test('les ids cachés sont conservés dans l’objet du module', async ({
    page,
  }) => {
    await gotoEditorWithSavedModule(page);

    await expect
      .poll(async () => {
        const module = await getModuleFromJsonPane(page);
        const grain = module.sections?.[0]?.grains?.[0];
        return {
          module: module.id,
          section: module.sections?.[0]?.id,
          grain: grain?.id,
          text: grain?.components?.[0]?.element?.id,
          qcu: grain?.components?.[1]?.element?.id,
        };
      })
      .toEqual({
        module: MODULE_ID,
        section: SECTION_ID,
        grain: GRAIN_ID,
        text: TEXT_ELEMENT_ID,
        qcu: QCU_ELEMENT_ID,
      });

    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      LOCALSTORAGE_KEY,
    );
    expect(saved.sections[0].grains[0].components[1].element.id).toBe(
      QCU_ELEMENT_ID,
    );
  });

  test('les ids numériques des propositions restent visibles', async ({
    page,
  }) => {
    await gotoEditorWithSavedModule(page);

    await expectSomeContainerDisplayed(
      page,
      'Module.sections.0.grains.0.components.1.element.proposals.0.id',
    );
  });
});

test.describe('Préférence utilisateur « Masquer les ids »', () => {
  test('est activée par défaut', async ({ page }) => {
    await gotoEditor(page);

    await expect(getHideIdsButton(page)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  test('la désactiver affiche les ids sans modifier le module', async ({
    page,
  }) => {
    await gotoEditorWithSavedModule(page);

    await getHideIdsButton(page).click();

    await expect(getHideIdsButton(page)).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('[name="Module[id]"]')).toBeVisible();
    await expect(page.locator('[name="Module[id]"]')).toHaveValue(MODULE_ID);
    for (const schemaPath of UUID_ID_SCHEMA_PATHS) {
      await expectSomeContainerDisplayed(page, schemaPath);
    }
    const module = await getModuleFromJsonPane(page);
    expect(module.sections[0].grains[0].components[1].element.id).toBe(
      QCU_ELEMENT_ID,
    );
  });

  test('la réactiver masque de nouveau les ids', async ({ page }) => {
    await gotoEditorWithSavedModule(page);

    await getHideIdsButton(page).click();
    await getHideIdsButton(page).click();

    await expect(getHideIdsButton(page)).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    for (const schemaPath of UUID_ID_SCHEMA_PATHS) {
      await expectAllContainersHidden(page, schemaPath);
    }
  });

  test('est enregistrée dans le localStorage', async ({ page }) => {
    await gotoEditor(page);

    await getHideIdsButton(page).click();
    expect(await getSavedPreferences(page)).toEqual({ hideUuidIds: false });

    await getHideIdsButton(page).click();
    expect(await getSavedPreferences(page)).toEqual({ hideUuidIds: true });
  });

  test('est restaurée depuis le localStorage au chargement', async ({
    page,
  }) => {
    await page.addInitScript(
      ({ key, value }) => {
        localStorage.setItem(key, value);
      },
      {
        key: PREFERENCES_LOCALSTORAGE_KEY,
        value: JSON.stringify({ hideUuidIds: false }),
      },
    );

    await gotoEditor(page);

    await expect(getHideIdsButton(page)).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('[name="Module[id]"]')).toBeVisible();
  });

  test('est conservée quand on supprime le module', async ({ page }) => {
    await gotoEditor(page);
    await getHideIdsButton(page).click();

    page.on('dialog', (dialog) => dialog.accept());
    await page.click('#reset-button');
    await page.waitForSelector('[name="Module[shortId]"]', {
      timeout: 30_000,
    });

    expect(await getSavedPreferences(page)).toEqual({ hideUuidIds: false });
    await expect(getHideIdsButton(page)).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('[name="Module[id]"]')).toBeVisible();
  });
});
