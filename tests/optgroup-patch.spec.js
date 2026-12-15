import { test, expect } from '@playwright/test';
import { gotoEditor } from './support/test.js';

const ENUM_GROUPS = { 'Groupe A': ['a1', 'a2'], 'Groupe B': ['b1'] };

test.describe('Patch optgroup - when an enum schema has options.enum_groups', () => {
  test('groupSelectOptions - should move options into optgroups and keep ungrouped options last', async ({
    page,
  }) => {
    await gotoEditor(page);

    const result = await page.evaluate(async (enumGroups) => {
      const { groupSelectOptions } = await import(
        '/modulix-editor/json-editor-optgroup-patch.js'
      );

      const select = document.createElement('select');
      for (const value of ['b1', 'a1', 'other', 'a2']) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = value;
        select.appendChild(option);
      }
      select.value = 'a2';

      groupSelectOptions(select, enumGroups);

      return {
        structure: [...select.children].map((child) =>
          child.tagName === 'OPTGROUP'
            ? { label: child.label, values: [...child.children].map((o) => o.value) }
            : child.value,
        ),
        selectedValue: select.value,
      };
    }, ENUM_GROUPS);

    expect(result.structure).toEqual([
      { label: 'Groupe A', values: ['a1', 'a2'] },
      { label: 'Groupe B', values: ['b1'] },
      'other',
    ]);
    expect(result.selectedValue).toBe('a2');
  });

  test('applyJsonEditorOptgroupPatch - should render optgroups and keep json-editor value in sync', async ({
    page,
  }) => {
    await gotoEditor(page);

    const result = await page.evaluate(async (enumGroups) => {
      const holder = document.createElement('div');
      document.body.appendChild(holder);

      const editor = new window.JSONEditor(holder, {
        schema: {
          type: 'string',
          enum: ['a1', 'a2', 'b1'],
          options: { enum_groups: enumGroups },
        },
        theme: 'bootstrap5',
      });
      await new Promise((resolve) => editor.on('ready', resolve));

      const select = holder.querySelector('select');
      const labels = [...select.querySelectorAll('optgroup')].map((g) => g.label);

      editor.setValue('b1');
      const selectAfterSetValue = select.value;

      select.value = 'a2';
      select.dispatchEvent(new Event('change'));
      const valueAfterUserChange = editor.getValue();

      editor.destroy();
      holder.remove();

      return { labels, selectAfterSetValue, valueAfterUserChange };
    }, ENUM_GROUPS);

    expect(result.labels).toEqual(['Groupe A', 'Groupe B']);
    expect(result.selectAfterSetValue).toBe('b1');
    expect(result.valueAfterUserChange).toBe('a2');
  });
});
